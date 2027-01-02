/**
 * K-042: the cron stores one snapshot window (the first 100 countries)
 * but reads looked up a key built from their own limit, so a request for the
 * top 5 never hit the snapshot. Reads inside the stored window must be served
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
} from "@/lib/services/leaderboard-snapshot.service";

const c = LEADERBOARD_SNAPSHOT_TARGETS.country;

beforeEach(() => {
  lookups.length = 0;
  stored = {
    [CacheKeys.leaderboardSnapshotKey(c.limit)]: Array.from({ length: 30 }, (_, i) => ({ rank: i + 1 })),
  };
});

describe("leaderboard snapshot windows (K-042)", () => {
  it("serves a smaller country board from the stored one", async () => {
    const rows = await readCountrySnapshotEntries(5);
    expect(rows?.map((r) => r.rank)).toEqual([1, 2, 3, 4, 5]);
    expect(lookups).toEqual([CacheKeys.leaderboardSnapshotKey(c.limit)]);
    expect(await readCountrySnapshotEntries(c.limit + 1)).toBeNull();
  });
});
