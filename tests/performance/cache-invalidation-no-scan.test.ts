/**
 * K-048: every fitness write awaited a full-keyspace Redis SCAN to clear one
 * user's home bundle. Writes must use exact DELs; only account erasure scans.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const deleted: string[] = [];
const scanned: string[] = [];

vi.mock("@/lib/cache", () => ({
  cacheDelete: vi.fn(async (key: string) => {
    deleted.push(key);
  }),
  cacheDeleteByPattern: vi.fn(async (pattern: string) => {
    scanned.push(pattern);
    return 0;
  }),
  staleCompanionKey: (key: string) => `${key}:stale`,
}));

const { invalidateHomeBundleCache, invalidateUserReadCaches, purgeUserCaches } = await import(
  "@/lib/cache/invalidate"
);
const { CacheKeys } = await import("@/lib/cache/keys");

const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

describe("fitness writes invalidate without SCAN (K-048)", () => {
  beforeEach(() => {
    deleted.length = 0;
    scanned.length = 0;
  });

  it("invalidateUserReadCaches deletes exact keys only", async () => {
    await invalidateUserReadCaches("u1");
    expect(scanned).toEqual([]);
    for (const offset of [-1, 0, 1]) {
      const key = CacheKeys.homeBundle("u1", day(offset));
      expect(deleted).toContain(key);
      expect(deleted).toContain(`${key}:stale`);
    }
    expect(deleted).toContain(CacheKeys.analyticsBundle("u1"));
    expect(deleted).toContain(CacheKeys.sessionGems("u1"));
  });

  it("invalidateHomeBundleCache deletes exact keys only", async () => {
    await invalidateHomeBundleCache("u1");
    expect(scanned).toEqual([]);
    expect(deleted).toContain(CacheKeys.homeBundle("u1"));
    expect(deleted).toContain(`${CacheKeys.homeBundle("u1")}:stale`);
  });

  it("account erasure still scans every user namespace", async () => {
    await purgeUserCaches("u1");
    expect(scanned.length).toBeGreaterThanOrEqual(5);
    expect(scanned.every((pattern) => pattern.includes("u1"))).toBe(true);
  });
});
