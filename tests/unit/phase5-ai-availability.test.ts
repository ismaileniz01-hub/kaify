/**
 * Phase 5: one user must not be able to switch AI off for everyone, and the
 * breaker must recover on its own.
 *  K-004  bad images are 400s; only AI provider faults feed the spike that
 *         turns on degraded mode; our own 503s do not extend it.
 *  K-005  a cancelled call does not open the shared breaker.
 *  K-022  with Redis unreachable the breaker still half-opens and closes.
 *  K-118  503 bodies carry no spend figures.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

vi.mock("@/lib/logger", () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

const degraded = { active: false, reason: "", since: "" };
vi.mock("@/lib/resilience/degraded-mode", () => ({
  getDegradedState: async () => degraded,
  enterDegradedMode: vi.fn(),
}));

import { ApiError, isProviderFault } from "@/lib/api/errors";
import { AiError, toApiError } from "@/lib/ai/errors";
import { assertAiAvailable } from "@/lib/api/ai-guard";
import { prepareVisionImage, validateAndProcessImage } from "@/lib/security/image";
import { recordApiError } from "@/lib/resilience/error-monitor";
import { resilient } from "@/lib/resilience";
import {
  CircuitOpenError,
  withCircuit,
  __resetAllCircuits,
  __setCircuitSharedStore,
} from "@/lib/resilience/circuit";
import { UpstreamHttpError } from "@/lib/resilience/error-taxonomy";
import { dailyAnomalyMinUsd } from "@/lib/ai/cost";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

beforeEach(() => {
  __resetAllCircuits();
  __setCircuitSharedStore(null);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  __resetAllCircuits();
});

describe("K-004: bad input does not count as a server fault", () => {
  it("undecodable image bytes are a 400", async () => {
    const junk = Buffer.from("definitely not an image, just text bytes").toString("base64");
    const err = await prepareVisionImage(junk).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(400);
    const err2 = await validateAndProcessImage(Buffer.from("GIF89a-but-broken"), "image/png").catch(
      (e: unknown) => e,
    );
    expect((err2 as ApiError).status).toBe(400);
  });

  it("provider failures are marked; caller and config errors are not", () => {
    expect(isProviderFault(toApiError(new AiError("AI_TIMEOUT", "t")))).toBe(true);
    expect(isProviderFault(toApiError(new AiError("AI_UPSTREAM", "u")))).toBe(true);
    expect(isProviderFault(toApiError(new AiError("AI_LOW_QUALITY", "q")))).toBe(false);
    expect(isProviderFault(new ApiError("INTERNAL_ERROR", "bug"))).toBe(false);
  });

  describe("spike detector", () => {
    let counters: Map<string, number>;
    beforeEach(() => {
      counters = new Map();
      vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.test");
      vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");
      vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
        const cmd = JSON.parse(init.body) as (string | number)[];
        const key = String(cmd[3]);
        const next = (counters.get(key) ?? 0) + 1;
        counters.set(key, next);
        return new Response(JSON.stringify({ result: next }), { status: 200 });
      });
    });

    const fire = async (n: number, rec: Parameters<typeof recordApiError>[0]) => {
      let tripped = false;
      for (let i = 0; i < n; i++) tripped = (await recordApiError(rec)).spikeDetected || tripped;
      return tripped;
    };

    it("our own 503s never trip it (they used to extend degraded mode)", async () => {
      expect(await fire(40, { route: "/api/chat/kai", status: 503, code: "SERVICE_UNAVAILABLE" })).toBe(false);
    });

    it("unrelated 500s (e.g. one user's broken uploads) never trip it", async () => {
      expect(await fire(40, { route: "/api/profile/avatar", status: 500, code: "INTERNAL_ERROR" })).toBe(false);
    });

    it("AI provider faults still do", async () => {
      expect(
        await fire(25, { route: "/api/chat/kai", status: 500, code: "INTERNAL_ERROR", providerFault: true }),
      ).toBe(true);
    });
  });

  it("the spend-anomaly check has an absolute floor", () => {
    expect(dailyAnomalyMinUsd()).toBe(5);
    const route = readFileSync(join(process.cwd(), "app/api/cron/cost-check/route.ts"), "utf8");
    expect(route).toContain("todayUsd >= dailyAnomalyMinUsd()");
  });
});

describe("K-005: a cancelled call does not open the shared breaker", () => {
  it("three user aborts leave the breaker closed", async () => {
    const ac = new AbortController();
    ac.abort();
    const aborted = () => Promise.reject(new DOMException("aborted", "AbortError"));
    for (let i = 0; i < 3; i++) {
      await expect(
        resilient("k005-provider", aborted, { retries: 0, threshold: 3, signal: ac.signal }),
      ).rejects.toBeDefined();
    }
    await expect(resilient("k005-provider", async () => "ok", { retries: 0, threshold: 3 })).resolves.toBe("ok");
  });

  it("real provider timeouts still open it", async () => {
    const timeout = () => Promise.reject(new UpstreamHttpError(503));
    for (let i = 0; i < 3; i++) {
      await expect(resilient("k005-real", timeout, { retries: 0, threshold: 3 })).rejects.toBeDefined();
    }
    await expect(resilient("k005-real", async () => "ok", { retries: 0, threshold: 3 })).rejects.toBeInstanceOf(
      CircuitOpenError,
    );
  });
});

describe("K-022: Redis unreachable", () => {
  it("the breaker half-opens and closes again instead of staying open forever", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.test");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");
    vi.stubGlobal("fetch", async () => new Response("bad gateway", { status: 502 }));

    const opts = { threshold: 2, cooldownMs: 40 };
    const boom = () => Promise.reject(new UpstreamHttpError(503));
    for (let i = 0; i < 2; i++) await expect(withCircuit("k022", boom, opts)).rejects.toBeDefined();
    await expect(withCircuit("k022", async () => "x", opts)).rejects.toBeInstanceOf(CircuitOpenError);

    await wait(60);
    await expect(withCircuit("k022", async () => "recovered", opts)).resolves.toBe("recovered");
    await expect(withCircuit("k022", async () => "still", opts)).resolves.toBe("still");
  });
});

describe("K-118: 503 bodies do not leak spend", () => {
  it("degraded mode answers without its internal reason", async () => {
    degraded.active = true;
    degraded.reason = "Platform daily AI spend cap reached ($12.34 / $10)";
    degraded.since = new Date().toISOString();
    const err = await assertAiAvailable().catch((e: unknown) => e);
    degraded.active = false;
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).details).toBeUndefined();
  });

  it("the platform cost cap error carries no figures", () => {
    const src = readFileSync(join(process.cwd(), "lib/ai/daily-cost-cap.ts"), "utf8");
    expect(src).not.toMatch(/\{\s*todayUsd: spend\.todayUsd, cap: hard/);
  });
});
