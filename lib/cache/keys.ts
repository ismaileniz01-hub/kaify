/**
 * Central cache key registry (Architecture Faz 2–3).
 * All Redis keys and TTLs live here — services must not invent ad-hoc keys.
 *
 * Never cache health data here (weight, meals, water, steps, workouts, chat).
 * Redis is run by an outside company whose contract forbids special category
 * data (KVKK Art. 6, GDPR Art. 9). tests/compliance/no-health-data-in-cache.test.ts
 * guards it.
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
  avatarSigned: 1800,
  coachesCatalog: 3600,
  coachById: 3600,
  /** Short TTL for session sub-reads (gems/streak/kai) between bootstrap storms. */
  sessionSlice: 45,
} as const;

export const CacheKeys = {
  marketItems: () => "market:items:v2",
  sessionGems: (userId: string) => `session:gems:v2:${userId}`,
  sessionStreak: (userId: string) => `session:streak:v1:${userId}`,
  sessionKai: (userId: string) => `session:kai:v1:${userId}`,
  coachesCatalog: () => "coaches:catalog:v1",
  coachById: (coachId: string) => `coaches:item:v1:${coachId}`,
  leaderboardCountry: (limit: number) => `lb:country:v1:${limit}`,
  leaderboardSnapshotKey: (limit: number) => `country:${limit}`,
  avatarSigned: (storagePath: string) => `avatar:signed:v1:${storagePath}`,
} as const;

/** SCAN patterns for user-scoped cache purge / broad invalidation. */
export const CachePatterns = {
  /** Home and analytics entries written before 2026-12-29; they expire within a day. */
  homeBundleAll: (userId: string) => `home:bundle:*:${userId}:*`,
  analyticsUser: (userId: string) => `analytics:*:${userId}`,
  sessionSlices: (userId: string) => `session:*:${userId}`,
  /** Signed avatar URLs live under the user's storage prefix. */
  avatarSigned: (userId: string) => `avatar:signed:v1:${userId}*`,
  /** Catch-all user-derived keys that embed the UUID. */
  userScoped: (userId: string) => `*:${userId}*`,
} as const;

export const CacheInvalidation = {
  marketCatalog: [CacheKeys.marketItems()],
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
