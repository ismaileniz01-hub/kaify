/**
 * K-035: the middleware awaits the Upstash rate-limit call on every API
 * request. A hung Upstash connection used to stall all traffic; the call now
 * gives up quickly and falls back to the in-process limiter.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/logger", () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

import { checkRateLimit } from "@/lib/rate-limit";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("rate limit with a hung Upstash (K-035)", () => {
  it("answers from the fallback within a second", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.test");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");
    // Never answers; only an abort signal ends it.
    vi.stubGlobal(
      "fetch",
      (_url: string, init?: { signal?: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("The operation timed out.", "TimeoutError")),
          );
        }),
    );

    const started = Date.now();
    const result = await Promise.race([
      checkRateLimit("k035:test", { requests: 10, windowMs: 60_000 }),
      new Promise<"hung">((r) => setTimeout(() => r("hung"), 3000)),
    ]);
    expect(result).not.toBe("hung");
    expect(Date.now() - started).toBeLessThan(1500);
    expect((result as { allowed: boolean }).allowed).toBe(true);
  });
});
