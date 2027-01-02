import { describe, expect, it } from "vitest";
import { CacheKeys, CacheTTL } from "@/lib/cache/keys";

describe("cache keys registry", () => {
  it("uses stable market catalog key", () => {
    expect(CacheKeys.marketItems()).toBe("market:items:v2");
  });

  it("parameterizes leaderboard keys", () => {
    expect(CacheKeys.leaderboardCountry(10)).toBe("lb:country:v1:10");
  });

  it("defines positive TTLs", () => {
    expect(CacheTTL.marketCatalog).toBeGreaterThan(0);
    expect(CacheTTL.leaderboardHot).toBeLessThan(CacheTTL.leaderboardStale);
    expect(CacheTTL.leaderboardWarm).toBeGreaterThan(CacheTTL.leaderboardHot);
    expect(CacheTTL.leaderboardWarm).toBeLessThanOrEqual(15 * 60);
    expect(CacheTTL.sessionSlice).toBeGreaterThan(0);
  });

  it("scopes session gem cache per user (v2 materialized balance)", () => {
    expect(CacheKeys.sessionGems("u1")).toBe("session:gems:v2:u1");
  });
});
