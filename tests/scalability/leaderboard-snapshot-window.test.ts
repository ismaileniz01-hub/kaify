/**
 * K-042: the cron stores one snapshot window (global 50 from 0, country 100)
 * but reads looked up a key built from their own limit, so a request for the
 * top 10 never hit the snapshot. Reads inside the stored window must be served
 * from it; reads outside it must fall through (null) to the live RPC.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const lookups: string[] = [];
let stored: Record<string, unknown> = {};

vi.mock("@/lib/supabase/admin", () => ({
  createAdminSupabaseClient: () => ({
    from: () => ({
      select: () => ({
        eq: (_c: string, key: string) => ({
          maybeSingle: async () => {
            lookups.push(key);
            const payload = stored[key];
            return {
              data: payload ? { snapshot_key: key, payload, refreshed_at: new Date().toISOString() } : null,
              error: null,
            };
          },
        }),
      }),
    }),
  }),
}));

import { CacheKeys } from "@/lib/cache/keys";
import {
  LEADERBOARD_SNAPSHOT_TARGETS,
  readCountrySnapshotEntries,
  readGlobalSnapshotEntries,
} from "@/lib/services/leaderboard-snapshot.service";

const g = LEADERBOARD_SNAPSHOT_TARGETS.global;
const c = LEADERBOARD_SNAPSHOT_TARGETS.country;

beforeEach(() => {
  lookups.length = 0;
  stored = {
    [CacheKeys.leaderboardSnapshotKey("global", g.limit, g.offset)]: Array.from({ length: g.limit }, (_, i) => ({
      rank: i + 1,
    })),
    [CacheKeys.leaderboardSnapshotKey("country", c.limit)]: Array.from({ length: 30 }, (_, i) => ({ rank: i + 1 })),
  };
});

describe("leaderboard snapshot windows (K-042)", () => {
  it("serves the top 10 from the stored top-50 snapshot", async () => {
    const rows = await readGlobalSnapshotEntries(10, 0);
    expect(rows?.map((r) => r.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(lookups).toEqual([CacheKeys.leaderboardSnapshotKey("global", g.limit, g.offset)]);
  });

  it("serves an inner page with the right offset", async () => {
    const rows = await readGlobalSnapshotEntries(10, 20);
    expect(rows?.[0]?.rank).toBe(21);
    expect(rows).toHaveLength(10);
  });

  it("falls through for a page past the stored window", async () => {
    expect(await readGlobalSnapshotEntries(10, 45)).toBeNull();
    expect(lookups).toEqual([]);
  });

  it("serves a smaller country board from the stored one", async () => {
    const rows = await readCountrySnapshotEntries(5);
    expect(rows?.map((r) => r.rank)).toEqual([1, 2, 3, 4, 5]);
    expect(await readCountrySnapshotEntries(c.limit + 1)).toBeNull();
  });
});
