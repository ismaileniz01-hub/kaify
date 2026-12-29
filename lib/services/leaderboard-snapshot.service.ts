import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cacheSet } from "@/lib/cache";
import { CacheKeys, CacheTTL } from "@/lib/cache/keys";
import { logger } from "@/lib/logger";
import {
  mapCountryLeaderboardEntry,
  type CountryLeaderboardDTO,
} from "@/lib/types/domain.types";

/** Snapshots older than this are ignored (cron should refresh every 15m). */
export const LEADERBOARD_SNAPSHOT_MAX_AGE_MS = 15 * 60 * 1000;

export const LEADERBOARD_SNAPSHOT_TARGETS = {
  country: { limit: 100 },
} as const;

type SnapshotRow = {
  snapshot_key: string;
  payload: unknown;
  refreshed_at: string;
};

export function isFresh(refreshedAt: string): boolean {
  const age = Date.now() - new Date(refreshedAt).getTime();
  return age >= 0 && age <= LEADERBOARD_SNAPSHOT_MAX_AGE_MS;
}

function parseCountryPayload(payload: unknown): CountryLeaderboardDTO[] | null {
  if (!Array.isArray(payload)) return null;
  return payload as CountryLeaderboardDTO[];
}

async function readSnapshotRow(key: string): Promise<SnapshotRow | null> {
  const admin = createAdminSupabaseClient();
  const { data, error } = await (admin as SupabaseClient)
    .from("leaderboard_snapshots")
    .select("snapshot_key, payload, refreshed_at")
    .eq("snapshot_key", key)
    .maybeSingle();

  if (error) {
    logger.warn("[leaderboard-snapshot] read failed", { key, error: error.message });
    return null;
  }
  return data as SnapshotRow | null;
}

/**
 * K-042: the cron stores one window (the first 100 countries). Reads used
 * their own limit as the key (e.g. 5), so they never matched and every request
 * fell through to the RPC. Any window inside the stored one is served from it.
 */
export async function readCountrySnapshotEntries(
  limit: number,
): Promise<CountryLeaderboardDTO[] | null> {
  const target = LEADERBOARD_SNAPSHOT_TARGETS.country;
  if (limit > target.limit) return null;
  const key = CacheKeys.leaderboardSnapshotKey(target.limit);
  const row = await readSnapshotRow(key);
  if (!row || !isFresh(row.refreshed_at)) return null;
  const entries = parseCountryPayload(row.payload);
  return entries ? entries.slice(0, limit) : null;
}

async function upsertSnapshot(key: string, payload: unknown): Promise<void> {
  const admin = createAdminSupabaseClient();
  const now = new Date().toISOString();

  const { error } = await (admin as SupabaseClient).from("leaderboard_snapshots").upsert(
    {
      snapshot_key: key,
      payload: payload as never,
      refreshed_at: now,
    },
    { onConflict: "snapshot_key" },
  );

  if (error) {
    logger.error("[leaderboard-snapshot] upsert failed", { key, error: error.message });
    throw error;
  }
}

/** Refreshes DB snapshots and warms Redis leaderboard keys. */
export async function refreshLeaderboardSnapshots(): Promise<{
  countryCount: number;
}> {
  const admin = createAdminSupabaseClient();
  const countryLimit = LEADERBOARD_SNAPSHOT_TARGETS.country.limit;

  const { data: countryRows, error: countryError } = await admin.rpc("get_country_leaderboard", {
    p_limit: countryLimit,
  });
  if (countryError) throw countryError;

  const countryEntries = (countryRows ?? [])
    .filter((row) => Boolean(row?.country_code))
    .map(mapCountryLeaderboardEntry);

  const countryKey = CacheKeys.leaderboardSnapshotKey(countryLimit);

  await Promise.all([
    upsertSnapshot(countryKey, countryEntries),
    cacheSet(CacheKeys.leaderboardCountry(countryLimit), countryEntries, CacheTTL.leaderboardWarm),
  ]);

  return { countryCount: countryEntries.length };
}
