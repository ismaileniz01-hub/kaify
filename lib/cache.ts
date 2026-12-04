import { logger } from "@/lib/logger";

/**
 * Lightweight read-through cache backed by Upstash Redis (REST).
 *
 * Fail-open by design: any cache error (misconfig, network, parse) silently
 * falls back to computing the value fresh, so caching can never take the app
 * down — it only reduces load when healthy. Use for data that is shared across
 * users or expensive to recompute (leaderboards, near-static catalogs).
 */

function isConfigured(): boolean {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? "";
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? "";
  return (
    url.length > 0 &&
    token.length > 0 &&
    !url.includes("your_") &&
    !token.includes("your_")
  );
}

export function isCacheConfigured(): boolean {
  return isConfigured();
}

async function redisCommand<T>(command: (string | number)[]): Promise<T | null> {
  const base = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!base || !token) return null;

  const res = await fetch(base, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
    // Never let a slow cache stall a request longer than necessary.
    signal: AbortSignal.timeout(300),
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { result?: T };
  return json.result ?? null;
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  if (!isConfigured()) return null;
  try {
    const raw = await redisCommand<string>(["GET", key]);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch (error) {
    logger.warn("cache get failed", {
      key,
      error: error instanceof Error ? error.message : "unknown",
    });
    return null;
  }
}

/** Returns true only when Redis acknowledged the SET (result OK). */
export async function cacheSet(
  key: string,
  value: unknown,
  ttlSeconds: number,
): Promise<boolean> {
  if (!isConfigured()) return false;
  try {
    const result = await redisCommand<string>([
      "SET",
      key,
      JSON.stringify(value),
      "EX",
      String(ttlSeconds),
    ]);
    return result === "OK";
  } catch (error) {
    logger.warn("cache set failed", {
      key,
      error: error instanceof Error ? error.message : "unknown",
    });
    return false;
  }
}

/**
 * SET key NX EX — returns true when this caller created the key.
 * Redis/cache outage returns false (fail-closed for lock acquisition).
 */
export async function cacheSetNx(
  key: string,
  value: unknown,
  ttlSeconds: number,
): Promise<boolean> {
  if (!isConfigured()) return false;
  try {
    const result = await redisCommand<string | null>([
      "SET",
      key,
      JSON.stringify(value),
      "EX",
      String(ttlSeconds),
      "NX",
    ]);
    return result === "OK";
  } catch (error) {
    logger.warn("cache setnx failed", {
      key,
      error: error instanceof Error ? error.message : "unknown",
    });
    return false;
  }
}

export type SetNxStatus = "acquired" | "taken" | "unavailable";

/**
 * K-022: SET NX with three outcomes. cacheSetNx folds "Redis is down" into
 * "someone else holds the key"; a lock that must not wedge when Redis is
 * unreachable (the circuit breaker's half-open probe) needs to tell them apart.
 */
export async function cacheSetNxStatus(
  key: string,
  value: unknown,
  ttlSeconds: number,
): Promise<SetNxStatus> {
  if (!isConfigured()) return "unavailable";
  const base = process.env.UPSTASH_REDIS_REST_URL as string;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN as string;
  try {
    const res = await fetch(base, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(["SET", key, JSON.stringify(value), "EX", String(ttlSeconds), "NX"]),
      signal: AbortSignal.timeout(300),
    });
    if (!res.ok) return "unavailable";
    const json = (await res.json()) as { result?: unknown; error?: unknown };
    if (json.error) return "unavailable";
    return json.result === "OK" ? "acquired" : "taken";
  } catch (error) {
    logger.warn("cache setnx status failed", {
      key,
      error: error instanceof Error ? error.message : "unknown",
    });
    return "unavailable";
  }
}

/** INCR with TTL refresh. Returns null when Redis is unavailable. */
export async function cacheIncr(key: string, ttlSeconds: number): Promise<number | null> {
  if (!isConfigured()) return null;
  try {
    const next = await redisCommand<number>(["INCR", key]);
    if (next === null) return null;
    await redisCommand(["EXPIRE", key, String(ttlSeconds)]);
    return Number(next);
  } catch (error) {
    logger.warn("cache incr failed", {
      key,
      error: error instanceof Error ? error.message : "unknown",
    });
    return null;
  }
}

export async function cacheDelete(key: string): Promise<void> {
  if (!isConfigured()) return;
  try {
    await redisCommand(["DEL", key]);
  } catch {
    // best-effort invalidation
  }
}

/** GET + DEL. Returns null when Redis is unavailable or the key is missing. */
export async function cacheTake<T>(key: string): Promise<T | null> {
  if (!isConfigured()) return null;
  try {
    const taken = await redisCommand<string>(["GETDEL", key]);
    if (taken) return JSON.parse(taken) as T;
  } catch {
    // GETDEL missing on older Redis — fall through to GET + DEL.
  }
  try {
    const raw = await cacheGet<T>(key);
    if (raw) await cacheDelete(key);
    return raw;
  } catch (error) {
    logger.warn("cache take failed", {
      key,
      error: error instanceof Error ? error.message : "unknown",
    });
    return null;
  }
}

/** Stale companion key written by `cachedWithStale`. */
export function staleCompanionKey(key: string): string {
  return `${key}:stale`;
}

/**
 * Deletes every key matching a Redis MATCH pattern (SCAN + DEL).
 * Used for user-scoped purge and home-bundle invalidation across legacy variants.
 */
export async function cacheDeleteByPattern(pattern: string): Promise<number> {
  if (!isConfigured()) return 0;
  let cursor = "0";
  let deleted = 0;
  try {
    do {
      const result = await redisCommand<[string, string[]]>([
        "SCAN",
        cursor,
        "MATCH",
        pattern,
        "COUNT",
        100,
      ]);
      if (!result) break;
      const [nextCursor, keys] = result;
      cursor = String(nextCursor);
      if (keys.length > 0) {
        const count = await redisCommand<number>(["DEL", ...keys]);
        deleted += Number(count ?? keys.length);
      }
    } while (cursor !== "0");
  } catch (error) {
    logger.warn("cache pattern delete failed", {
      pattern,
      error: error instanceof Error ? error.message : "unknown",
    });
  }
  return deleted;
}

/**
 * Read-through helper: returns the cached value when present, otherwise runs
 * `producer`, caches the result, and returns it. Errors thrown by `producer`
 * propagate (and are never cached).
 *
 * In-process singleflight: concurrent misses for the same key share one producer
 * (reduces stampede on cold Redis / DB fallback).
 */
const inflightProducers = new Map<string, Promise<unknown>>();

export async function cached<T>(
  key: string,
  ttlSeconds: number,
  producer: () => Promise<T>,
): Promise<T> {
  const hit = await cacheGet<T>(key);
  if (hit !== null) return hit;

  const existing = inflightProducers.get(key);
  if (existing) return existing as Promise<T>;

  const pending = (async () => {
    try {
      const fresh = await producer();
      await cacheSet(key, fresh, ttlSeconds);
      return fresh;
    } finally {
      inflightProducers.delete(key);
    }
  })();

  inflightProducers.set(key, pending);
  return pending;
}

/**
 * Read-through cache with stale fallback: if `producer` throws, serve the last
 * good value from a longer-lived stale key instead of failing the request.
 *
 * Fresh hits do not rewrite the stale companion (PERF-006). Misses write both
 * keys once after the producer succeeds.
 */
export async function cachedWithStale<T>(
  key: string,
  ttlSeconds: number,
  staleTtlSeconds: number,
  producer: () => Promise<T>,
): Promise<T> {
  const staleKey = staleCompanionKey(key);
  const hit = await cacheGet<T>(key);
  if (hit !== null) return hit;

  const existing = inflightProducers.get(key);
  if (existing) return existing as Promise<T>;

  const pending = (async () => {
    try {
      const fresh = await producer();
      await cacheSet(key, fresh, ttlSeconds);
      await cacheSet(staleKey, fresh, staleTtlSeconds);
      return fresh;
    } catch (error) {
      const stale = await cacheGet<T>(staleKey);
      if (stale !== null) {
        logger.warn("cache stale fallback served", { key });
        return stale;
      }
      throw error;
    } finally {
      inflightProducers.delete(key);
    }
  })();

  inflightProducers.set(key, pending);
  return pending as Promise<T>;
}
