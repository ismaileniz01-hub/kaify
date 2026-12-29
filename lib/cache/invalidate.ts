import { cacheDelete, cacheDeleteByPattern } from "@/lib/cache";
import { CacheInvalidation, CachePatterns } from "@/lib/cache/keys";

/** Clears short-lived session slices (gems/streak/kai). */
export async function invalidateSessionSliceCaches(userId: string): Promise<void> {
  await Promise.all(
    CacheInvalidation.sessionSlices(userId).map((key) => cacheDelete(key)),
  );
}

/**
 * Clears what a fitness write can change in the cache. Health values (meals,
 * water, weight, steps) are never cached outside our database, so only the
 * session slices are left to clear.
 */
export async function invalidateUserReadCaches(userId: string): Promise<void> {
  await invalidateSessionSliceCaches(userId);
}

/**
 * Purges every user-derived Redis namespace after account deletion.
 * Must not rely solely on TTL — erasure requires active invalidation.
 */
export async function purgeUserCaches(userId: string): Promise<void> {
  await Promise.all([
    cacheDeleteByPattern(CachePatterns.homeBundleAll(userId)),
    cacheDeleteByPattern(CachePatterns.analyticsUser(userId)),
    cacheDeleteByPattern(CachePatterns.sessionSlices(userId)),
    cacheDeleteByPattern(CachePatterns.avatarSigned(userId)),
    // Exact known keys (in case SCAN misses edge encodings).
    ...CacheInvalidation.sessionSlices(userId).map((key) => cacheDelete(key)),
  ]);
}
