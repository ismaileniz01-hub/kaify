import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { ApiError } from "@/lib/api/errors";
import { cachedWithStale } from "@/lib/cache";
import { CacheKeys, CacheTTL } from "@/lib/cache/keys";
import { logger } from "@/lib/logger";
import {
  mapCountryLeaderboardEntry,
  type CountryLeaderboardDTO,
} from "@/lib/types/domain.types";
import { readCountrySnapshotEntries } from "@/lib/services/leaderboard-snapshot.service";

async function loadCountryLeaderboardEntries(
  limit: number,
): Promise<CountryLeaderboardDTO[]> {
  const snapshot = await readCountrySnapshotEntries(limit);
  if (snapshot) return snapshot;

  const admin = createAdminSupabaseClient();
  const { data, error } = await admin.rpc("get_country_leaderboard", {
    p_limit: limit,
  });
  if (error) {
    logger.error("[leaderboard.service] country error", { error: error.message });
    throw new ApiError("INTERNAL_ERROR", "Could not load the country ranking.");
  }
  return (data ?? []).map(mapCountryLeaderboardEntry);
}

/** Public country leaderboard (anon-safe RPC). Used by legacy/demo routes. */
export async function getPublicCountryLeaderboard(params: {
  limit: number;
}): Promise<CountryLeaderboard> {
  return getCountryLeaderboard(params);
}

export type CountryLeaderboard = {
  leaderboard: CountryLeaderboardDTO[];
};

/** Countries ranked by aggregate streak. */
export async function getCountryLeaderboard(params: {
  limit: number;
}): Promise<CountryLeaderboard> {
  const entries = await cachedWithStale(
    CacheKeys.leaderboardCountry(params.limit),
    CacheTTL.leaderboardHot,
    CacheTTL.leaderboardStale,
    async () => loadCountryLeaderboardEntries(params.limit),
  );

  return {
    leaderboard: entries,
  };
}
