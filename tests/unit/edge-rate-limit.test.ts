/**
 * Members on one gym or carrier network share an address. The edge limit used
 * to count them together, so a busy gym locked everyone out.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/logger", () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));
vi.mock("@/lib/supabase/middleware", async () => {
  const { NextResponse } = await import("next/server");
  return { updateSupabaseSession: async () => ({ response: NextResponse.next() }) };
});

import { middleware } from "@/middleware";
import { checkRateLimits } from "@/lib/rate-limit";
import { edgeRateLimitChecks } from "@/lib/security/edge-rate-limit";

let address = 0;
const nextAddress = () => `198.51.100.${++address}`;
const session = (user: string) => `sb-test-auth-token=base64-${user.padEnd(60, "x")}`;

function request(path: string, ip: string, cookie = "", accept = "*/*") {
  return new NextRequest(`https://kaifyai.org${path}`, {
    headers: {
      "x-real-ip": ip,
      accept,
      "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15",
      ...(cookie ? { cookie } : {}),
    },
  });
}

async function refused(count: number, make: (i: number) => NextRequest): Promise<number> {
  let n = 0;
  for (let i = 0; i < count; i++) if ((await middleware(make(i))).status === 429) n += 1;
  return n;
}

beforeEach(() => {
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("edge rate limit", () => {
  it("lets 40 members on one address each load their screens", async () => {
    const ip = nextAddress();
    expect(await refused(1200, (i) => request("/api/v1/home", ip, session(`member-${i % 40}-`)))).toBe(0);
  }, 30_000);

  it("still stops one member who floods", async () => {
    const ip = nextAddress();
    expect(await refused(450, () => request("/api/v1/home", ip, session("flooder-")))).toBe(50);
  });

  it("still stops an address without a session", async () => {
    const ip = nextAddress();
    expect(await refused(450, () => request("/api/v1/home", ip))).toBe(50);
  });

  it("gives made-up sessions no unlimited traffic", async () => {
    const ip = nextAddress();
    expect(await refused(3100, (i) => request("/api/v1/home", ip, session(`fake-${i}-`)))).toBe(100);
  }, 30_000);

  it("counts link prefetches apart from pages the member opens", async () => {
    const ip = nextAddress();
    const cookie = session("walker-");
    expect(await refused(600, () => request("/library", ip, cookie))).toBe(0);
    expect(await refused(20, () => request("/library", ip, cookie, "text/html"))).toBe(0);
  });

  it("never puts the session itself in a counter name", async () => {
    const { checks } = await edgeRateLimitChecks(request("/library", "203.0.113.9", session("secret-")), "203.0.113.9");
    expect(checks).toHaveLength(2);
    expect(JSON.stringify(checks)).not.toContain("secret-");
  });

  it("counts both limits in one Redis round trip", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.test");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");
    const bodies: unknown[][] = [];
    vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
      bodies.push(JSON.parse(init.body));
      return Response.json([
        { result: null }, { result: 5 }, { result: 30_000 },
        { result: "OK" }, { result: 3001 }, { result: 60_000 },
      ]);
    });
    const result = await checkRateLimits([
      { key: "a", config: { requests: 400, windowMs: 60_000 } },
      { key: "b", config: { requests: 3000, windowMs: 60_000 } },
    ]);
    // Also when a window has just opened ("OK"): its expiry comes with SET.
    expect(bodies).toEqual([[
      ["SET", "rl:a", 0, "PX", 60_000, "NX"], ["INCR", "rl:a"], ["PTTL", "rl:a"],
      ["SET", "rl:b", 0, "PX", 60_000, "NX"], ["INCR", "rl:b"], ["PTTL", "rl:b"],
    ]]);
    expect(result).toMatchObject({ allowed: false, limit: 3000, resetMs: 60_000 });
  });
});

describe("public endpoints", () => {
  it("do not share one allowance between avatars, beacons and the leaderboard", async () => {
    const { enforcePublicRateLimit, AI_RATE_LIMITS } = await import("@/lib/api/rate-guard");
    const ip = nextAddress();
    // A leaderboard page asks for 50 avatars; ten people open it together.
    for (let i = 0; i < 500; i++) await enforcePublicRateLimit(ip, "public_media");
    await expect(enforcePublicRateLimit(ip, "client_beacon")).resolves.toBeUndefined();
    await expect(enforcePublicRateLimit(ip, "public_leaderboard")).resolves.toBeUndefined();
    expect(AI_RATE_LIMITS.public_media.requests).toBeGreaterThanOrEqual(500);
  });

  it("holds password guesses against one account, without locking out its owner", async () => {
    const { enforcePasswordTargetRateLimit } = await import("@/lib/api/rate-guard");
    const [attacker, owner] = [nextAddress(), nextAddress()];
    for (let i = 0; i < 10; i++) await enforcePasswordTargetRateLimit("hash-of-owner", attacker);
    await expect(enforcePasswordTargetRateLimit("hash-of-owner", attacker)).rejects.toMatchObject({ code: "RATE_LIMITED" });
    await expect(enforcePasswordTargetRateLimit("hash-of-owner", owner)).resolves.toBeUndefined();
  });
});
