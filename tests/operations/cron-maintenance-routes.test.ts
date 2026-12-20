/** cost-check, cleanup and self-recovery cron routes. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createFakeSupabase } from "../helpers/fake-supabase";

const db = createFakeSupabase();
const h = vi.hoisted(() => ({
  alerts: [] as { alertType: string; severity: string }[],
  runs: [] as [string, string][],
  degraded: [] as string[],
  degradedActive: false,
  exited: 0,
  snapshot: { todayUsd: 0, avgDailyUsd: 0, topUsersToday: [] as unknown[] },
  crons: [] as unknown[],
  outbox: { pending: 0, oldestAgeMinutes: null as number | null, poison: 0 },
  backupStatus: "ok",
  cache: new Map<string, unknown>(),
  circuits: [] as { name: string; open: boolean }[],
  reset: [] as string[],
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabaseClient: () => db.client }));
vi.mock("@/lib/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("@/lib/services/cost-admin.service", () => ({
  createCostAlert: async (a: { alertType: string; severity: string }) => void h.alerts.push(a),
}));
vi.mock("@/lib/services/cost-cron.service", () => ({ getCronCostSnapshot: async () => h.snapshot }));
vi.mock("@/lib/services/outbox-processor.service", () => ({ getOutboxBacklog: async () => h.outbox }));
vi.mock("@/lib/ai/cost", () => ({
  dailyAnomalyMultiplier: () => 3,
  dailyAnomalyMinUsd: () => 1,
  userDailyTokenAlertThreshold: () => 1000,
}));
vi.mock("@/lib/ai/daily-cost-cap", () => ({ platformDailyUsdHardCap: () => 50 }));
vi.mock("@/lib/services/cron-monitor.service", () => ({
  getCronSnapshots: async () => h.crons,
  recordCronRun: async (name: string, status: string) => void h.runs.push([name, status]),
}));
vi.mock("@/lib/resilience/degraded-mode", () => ({
  enterDegradedMode: async (msg: string) => void h.degraded.push(msg),
  exitDegradedMode: async () => {
    h.exited += 1;
    h.degradedActive = false;
  },
  getDegradedState: async () => ({ active: h.degradedActive }),
}));
vi.mock("@/lib/resilience/circuit", () => ({
  getCircuitSnapshots: () => h.circuits,
  resetCircuit: (name: string) => void h.reset.push(name),
}));
vi.mock("@/lib/services/backup-verification.service", () => ({
  runBackupVerification: async () => ({
    status: h.backupStatus,
    manifest: { migrations: { latestVersion: "20261204" } },
    errors: [],
  }),
  persistBackupVerification: async () => undefined,
}));
vi.mock("@/lib/cache", () => ({
  cacheGet: async (k: string) => h.cache.get(k) ?? null,
  cacheSet: async (k: string, v: unknown) => void h.cache.set(k, v),
  cacheDelete: async (k: string) => void h.cache.delete(k),
}));

import { GET as costCheck } from "@/app/api/cron/cost-check/route";
import { GET as cleanup } from "@/app/api/cron/cleanup/route";
import { GET as selfRecovery } from "@/app/api/cron/self-recovery/route";

const req = (path: string, secret = "cron-secret") =>
  new NextRequest(`http://localhost${path}`, { headers: { authorization: `Bearer ${secret}` } });

async function body(res: Response) {
  const json = (await res.json()) as { data?: Record<string, unknown> } & Record<string, unknown>;
  return (json.data ?? json) as Record<string, unknown>;
}

beforeEach(() => {
  vi.stubEnv("CRON_SECRET", "cron-secret");
  db.reset();
  h.alerts.length = 0;
  h.runs.length = 0;
  h.degraded.length = 0;
  h.degradedActive = false;
  h.exited = 0;
  h.snapshot = { todayUsd: 0, avgDailyUsd: 0, topUsersToday: [] };
  h.crons = [];
  h.outbox = { pending: 0, oldestAgeMinutes: null, poison: 0 };
  h.backupStatus = "ok";
  h.cache.clear();
  h.circuits = [];
  h.reset.length = 0;
});

afterEach(() => vi.unstubAllEnvs());

describe("GET /api/cron/cost-check", () => {
  it("rejects a wrong secret", async () => {
    expect((await costCheck(req("/api/cron/cost-check", "nope"))).status).toBe(401);
  });

  it("is quiet on a normal day", async () => {
    const res = await costCheck(req("/api/cron/cost-check"));
    expect(res.status).toBe(200);
    expect(await body(res)).toMatchObject({ alertsCreated: 0 });
    expect(h.runs).toEqual([["cost-check", "ok"]]);
  });

  it("enters degraded mode at the platform hard cap", async () => {
    h.snapshot = { todayUsd: 60, avgDailyUsd: 1, topUsersToday: [] };
    await costCheck(req("/api/cron/cost-check"));
    expect(h.alerts.map((a) => a.alertType)).toEqual(["platform_spend_cap"]);
    expect(h.degraded).toHaveLength(1);
  });

  it("flags a spend spike, heavy users, quota blocks, stale crons and outbox poison", async () => {
    h.snapshot = {
      todayUsd: 10,
      avgDailyUsd: 2,
      topUsersToday: [
        { user_id: "aaaaaaaa-1111", total_tokens: 5000, estimated_usd: 1.5 },
        { user_id: "bbbbbbbb-2222", total_tokens: 10, estimated_usd: 0.01 },
      ],
    };
    db.queue("usage_events:select", { data: null, error: null, count: 12 });
    h.crons = [
      { jobName: "cleanup", stale: true, neverRan: true, lastStatus: null },
      { jobName: "notifications", stale: true, neverRan: false, staleHours: 30, lastStatus: "ok" },
      { jobName: "outbox", stale: false, neverRan: false, lastStatus: "error" },
      { jobName: "fine", stale: false, neverRan: false, lastStatus: "ok" },
    ];
    h.outbox = { pending: 3, oldestAgeMinutes: 5, poison: 1 };
    const out = await body(await costCheck(req("/api/cron/cost-check")));
    expect(h.alerts.map((a) => a.alertType)).toEqual([
      "global_spend_spike",
      "user_token_spike",
      "quota_blocks_spike",
      "cron_stale",
      "cron_stale",
      "cron_stale",
      "outbox_backlog",
    ]);
    expect(h.alerts.at(-1)!.severity).toBe("critical");
    expect(out.alertsCreated).toBe(7);
    const userAlert = (out.alerts as string[])[1]!;
    expect(userAlert).toContain("aaaaaaaa…");
    expect(userAlert).not.toContain("1111");
  });

  it("records a failed run", async () => {
    h.snapshot = null as never;
    expect((await costCheck(req("/api/cron/cost-check"))).status).toBe(500);
    expect(h.runs).toEqual([["cost-check", "error"]]);
  });
});

describe("GET /api/cron/cleanup", () => {
  it("unlocks team chat for long streaks and clears expired idempotency keys", async () => {
    db.queue("user_streaks:select", { data: [{ user_id: "u1" }, { user_id: "u2" }], error: null });
    db.queue("profiles:update", { data: [{ id: "u1" }], error: null });
    db.queue("idempotency_keys:delete", { data: [{ id: 1 }, { id: 2 }], error: null }, { data: [{ id: 3 }], error: null });
    h.cache.set("cron:cleanup:streak:cursor:v1", { from: 0 });
    const out = await body(await cleanup(req("/api/cron/cleanup")));
    expect(out.results).toEqual({
      teamChatUnlocked: 1,
      expiredIdempotencyKeysDeleted: 2,
      stuckIdempotencyKeysRecovered: 1,
      complete: true,
      resumedFromCursor: true,
    });
    expect(h.cache.has("cron:cleanup:streak:cursor:v1")).toBe(false);
    // The safety-facts backfill found nothing to move and marked itself done.
    expect(h.cache.get("cron:safety-facts-backfill:cursor:v1")).toEqual({
      phase: "done",
      afterId: null,
    });
    expect(h.cache.size).toBe(1);
    expect(h.runs).toEqual([["backup-verification", "ok"], ["cleanup", "ok"]]);
  });

  it("records a failing backup verification and a failed run", async () => {
    h.backupStatus = "error";
    db.queue("idempotency_keys:delete", () => {
      throw new Error("db down");
    });
    expect((await cleanup(req("/api/cron/cleanup"))).status).toBe(500);
    expect(h.runs).toEqual([["backup-verification", "error"], ["cleanup", "error"]]);
  });
});

describe("GET /api/cron/self-recovery", () => {
  it("leaves degraded mode and resets open circuits once the database answers", async () => {
    h.degradedActive = true;
    let out = await body(await selfRecovery(req("/api/cron/self-recovery")));
    expect(out).toMatchObject({ database: "ok", degradedBefore: true, recovered: true, degradedAfter: false });
    expect(h.exited).toBe(1);

    h.circuits = [{ name: "anthropic", open: true }, { name: "gemini", open: false }];
    out = await body(await selfRecovery(req("/api/cron/self-recovery")));
    expect(out).toMatchObject({ openCircuits: ["anthropic"], recovered: true });
    expect(h.reset).toEqual(["anthropic"]);
  });

  it("changes nothing while the database is down", async () => {
    h.degradedActive = true;
    h.circuits = [{ name: "anthropic", open: true }];
    db.queue("profiles:select", { data: null, error: { message: "down" } });
    const out = await body(await selfRecovery(req("/api/cron/self-recovery")));
    expect(out).toMatchObject({ database: "down", recovered: false, degradedAfter: true });
    expect(h.reset).toEqual([]);
    expect(h.runs).toEqual([["self-recovery", "error"]]);
  });
});
