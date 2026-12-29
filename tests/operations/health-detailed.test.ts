/** GET /api/health with CRON_SECRET: full dependency checks. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createFakeSupabase } from "../helpers/fake-supabase";

const db = createFakeSupabase();
const h = vi.hoisted(() => ({
  upstash: { configured: true, ok: true },
  circuits: [] as { provider: string; open: boolean }[],
  degraded: { active: false } as { active: boolean; reason?: string; since?: string } | Error,
  crons: [] as unknown[] | Error,
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabaseClient: () => db.client }));
vi.mock("@/lib/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("@/lib/rate-limit", () => ({ upstashHealth: async () => h.upstash }));
vi.mock("@/lib/ai/circuit-breaker", () => ({ getCircuitSnapshots: () => h.circuits }));
vi.mock("@/lib/resilience/degraded-mode", () => ({
  getDegradedState: async () => {
    if (h.degraded instanceof Error) throw h.degraded;
    return h.degraded;
  },
}));
vi.mock("@/lib/services/cron-monitor.service", () => ({
  getCronSnapshots: async () => {
    if (h.crons instanceof Error) throw h.crons;
    return h.crons;
  },
}));

import { GET } from "@/app/api/health/route";

type Body = { status: string; checks: Record<string, { status: string; detail?: string }> };
const detailed = async () => {
  const res = await GET(new NextRequest("http://localhost/api/health", { headers: { authorization: "Bearer s3cret" } }));
  return { status: res.status, body: (await res.json()) as Body };
};

beforeEach(() => {
  vi.stubEnv("CRON_SECRET", "s3cret");
  vi.stubEnv("DATA_ENCRYPTION_KEY", `k1:${Buffer.alloc(32, 7).toString("base64")}`);
  db.reset();
  h.upstash = { configured: true, ok: true };
  h.circuits = [];
  h.degraded = { active: false };
  h.crons = [];
});

afterEach(() => vi.unstubAllEnvs());

describe("detailed health", () => {
  it("is ok when every dependency answers", async () => {
    const { status, body } = await detailed();
    expect(status).toBe(200);
    expect(body.status).toBe("ok");
    expect(Object.values(body.checks).map((c) => c.status)).toEqual(Array(7).fill("ok"));
  });

  it("reports field encryption down in production without a key, and stays up", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DATA_ENCRYPTION_KEY", "");
    const { status, body } = await detailed();
    expect(status).toBe(200);
    expect(body.checks.fieldEncryption.status).toBe("down");
  });

  it("reports impaired non-critical checks but stays 200", async () => {
    db.queueStorage("avatars:list", { data: null, error: { message: "bucket" } });
    h.circuits = [{ provider: "anthropic", open: true }, { provider: "gemini", open: false }];
    h.degraded = { active: true, since: "2026-12-06T10:00:00Z" };
    h.crons = [{ jobName: "cleanup", stale: true, lastStatus: "ok" }];
    const { status, body } = await detailed();
    expect(status).toBe(200);
    expect(body.checks.storage).toEqual({ status: "degraded", detail: "bucket" });
    expect(body.checks.ai).toEqual({ status: "degraded", detail: "open: anthropic" });
    expect(body.checks.degradedMode.detail).toContain("2026-12-06");
    expect(body.checks.cron).toEqual({ status: "degraded", detail: "late or failing: cleanup" });
  });

  it("returns 503 when the database or rate limiter is down", async () => {
    db.queue("profiles:select", { data: null, error: { message: "refused" } });
    h.circuits = [{ provider: "anthropic", open: true }];
    const { status, body } = await detailed();
    expect(status).toBe(503);
    expect(body.status).toBe("degraded");
    expect(body.checks.database).toEqual({ status: "down", detail: "refused" });
    expect(body.checks.ai.status).toBe("down");

    db.reset();
    h.circuits = [];
    h.upstash = { configured: true, ok: false };
    expect((await detailed()).body.checks.rateLimiter).toEqual({ status: "down", detail: "ping failed" });
  });

  it("skips the rate limiter outside production when Upstash is not set up", async () => {
    h.upstash = { configured: false, ok: false };
    expect((await detailed()).body.checks.rateLimiter.status).toBe("skipped");
    vi.stubEnv("NODE_ENV", "production");
    expect((await detailed()).status).toBe(503);
  });

  it("turns thrown checks into statuses instead of failing", async () => {
    db.queue("profiles:select", () => {
      throw new Error("client exploded");
    });
    db.queueStorage("avatars:list", () => {
      throw new Error("storage exploded");
    });
    h.degraded = new Error("redis");
    h.crons = new Error("table missing");
    const { body } = await detailed();
    expect(body.checks.database).toEqual({ status: "down", detail: "client exploded" });
    expect(body.checks.storage).toEqual({ status: "degraded", detail: "storage exploded" });
    expect(body.checks.degradedMode).toEqual({ status: "skipped", detail: "redis" });
    expect(body.checks.cron).toEqual({ status: "degraded", detail: "table missing" });
  });
});
