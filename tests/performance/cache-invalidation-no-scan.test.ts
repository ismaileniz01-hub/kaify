/**
 * K-048: every fitness write awaited a full-keyspace Redis SCAN to clear one
 * user's cached data. Writes must use exact DELs; only account erasure scans.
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
}));

const { invalidateUserReadCaches, purgeUserCaches } = await import(
  "@/lib/cache/invalidate"
);
const { CacheKeys } = await import("@/lib/cache/keys");

describe("fitness writes invalidate without SCAN (K-048)", () => {
  beforeEach(() => {
    deleted.length = 0;
    scanned.length = 0;
  });

  it("invalidateUserReadCaches deletes exact keys only", async () => {
    await invalidateUserReadCaches("u1");
    expect(scanned).toEqual([]);
    expect(deleted).toContain(CacheKeys.sessionGems("u1"));
  });

  it("account erasure still scans every user namespace", async () => {
    await purgeUserCaches("u1");
    expect(scanned.length).toBeGreaterThanOrEqual(4);
    expect(scanned.every((pattern) => pattern.includes("u1"))).toBe(true);
  });
});
