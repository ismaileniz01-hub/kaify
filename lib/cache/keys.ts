/**
 * Central cache key registry (Architecture Faz 2–3).
 * All Redis keys and TTLs live here — services must not invent ad-hoc keys.
 */

export const CacheTTL = {
  marketCatalog: 300,
  /** Short live-miss TTL when cron has not warmed the key. */
  leaderboardHot: 60,
  /**
   * Cron warm TTL — keep Redis hot between 15m snapshot runs
   * (slightly under LEADERBOARD_SNAPSHOT_MAX_AGE_MS).
   */
  leaderboardWarm: 840,
  leaderboardStale: 3600,
  /** Per-user rank — O(n) RPC; cache aggressively relative to list TTL. */
  leaderboardRank: 120,
  analyticsUser: 120,
  analyticsUserStale: 1200,
  avatarSigned: 1800,
  coachesCatalog: 3600,
  coachById: 3600,
  homeBundle: 300,
  homeBundleStale: 86_400,
  /** Short TTL for session sub-reads (gems/streak/kai) between bootstrap storms. */
  sessionSlice: 45,
} as const;

function utcDayKey(offsetDays = 0): string {
  return new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);
}

export const CacheKeys = {
  marketItems: () => "market:items:v2",
  analyticsBundle: (userId: string) => `analytics:bundle:v2:${userId}`,
  analyticsToday: (userId: string) => `analytics:today:v2:${userId}`,
  /** @deprecated use analyticsBundle — kept for invalidation compat */
  analyticsUser: (userId: string) => `analytics:bundle:v2:${userId}`,
  /**
   * Home screen core bundle — locale-free (v3).
   * Localized strings (motivation / tip / insight) are applied after cache read.
   * Day segment bounds freshness to the UTC calendar day.
   */
  homeBundle: (userId: string, day = utcDayKey()) =>
    `home:bundle:v3:${userId}:${day}`,
  sessionGems: (userId: string) => `session:gems:v2:${userId}`,
  sessionStreak: (userId: string) => `session:streak:v1:${userId}`,
  sessionKai: (userId: string) => `session:kai:v1:${userId}`,
  coachesCatalog: () => "coaches:catalog:v1",
  coachById: (coachId: string) => `coaches:item:v1:${coachId}`,
  leaderboardGlobal: (limit: number, offset: number) =>
    `lb:global:v1:${limit}:${offset}`,
  leaderboardCountry: (limit: number) => `lb:country:v1:${limit}`,
  leaderboardRank: (userId: string) => `lb:rank:v1:${userId}`,
  leaderboardSnapshotKey: (kind: "global" | "country", limit: number, offset = 0) =>
    kind === "global" ? `global:${limit}:${offset}` : `country:${limit}`,
  avatarSigned: (storagePath: string) => `avatar:signed:v1:${storagePath}`,
} as const;

/** SCAN patterns for user-scoped cache purge / broad invalidation. */
export const CachePatterns = {
  /** Current + legacy home keys (v2 locale variants and v3) for a user. */
  homeBundleAll: (userId: string) => `home:bundle:*:${userId}:*`,
  analyticsUser: (userId: string) => `analytics:*:${userId}`,
  sessionSlices: (userId: string) => `session:*:${userId}`,
  leaderboardRank: (userId: string) => `lb:rank:v1:${userId}`,
  /** Signed avatar URLs live under the user's storage prefix. */
  avatarSigned: (userId: string) => `avatar:signed:v1:${userId}*`,
  /** Catch-all user-derived keys that embed the UUID. */
  userScoped: (userId: string) => `*:${userId}*`,
} as const;

/** Invalidate after analytics writes. */
export const CacheInvalidation = {
  marketCatalog: [CacheKeys.marketItems()],
  analyticsUser: (userId: string) => [
    CacheKeys.analyticsBundle(userId),
    CacheKeys.analyticsToday(userId),
    CacheKeys.homeBundle(userId),
  ],
  /**
   * Exact home-bundle keys a write can affect: the UTC day before, of and after
   * now (a local day spans two UTC days). Callers also delete stale companions.
   * No SCAN: writes must stay O(1) however large the keyspace is (K-048).
   */
  homeBundle: (userId: string) => [
    CacheKeys.homeBundle(userId, utcDayKey(-1)),
    CacheKeys.homeBundle(userId),
    CacheKeys.homeBundle(userId, utcDayKey(1)),
  ],
  leaderboardRank: (userId: string) => [CacheKeys.leaderboardRank(userId)],
  sessionSlices: (userId: string) => [
    CacheKeys.sessionGems(userId),
    CacheKeys.sessionStreak(userId),
    CacheKeys.sessionKai(userId),
  ],
  coachesCatalog: () => [CacheKeys.coachesCatalog()],
  allLeaderboards: () => [
    // Prefix invalidation not supported — document TTL-bound freshness.
    // Admin catalog changes use marketCatalog only.
  ],
} as const;
