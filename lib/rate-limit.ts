import { logger } from "@/lib/logger";

type RateLimitConfig = {
  requests: number;
  windowMs: number;
};

export type RateLimitCheck = { key: string; config: RateLimitConfig };

export type RateLimitOptions = {
  /**
   * When Upstash is missing or errors in production, deny instead of using a
   * per-instance memory fallback. Use on high-cost endpoints (AI, check-in).
   */
  failClosedInProduction?: boolean;
};

type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  limit: number;
  resetMs: number;
};

const memoryStore = new Map<string, { count: number; resetTime: number }>();

/** Memory fallback upkeep (K-095): drop expired windows, never grow without bound. */
const MEMORY_SWEEP_EVERY = 500;
const MEMORY_MAX_KEYS = 50_000;
let memoryCallsSinceSweep = 0;

function sweepMemoryStore(now: number): void {
  for (const [key, record] of memoryStore) {
    if (now > record.resetTime) memoryStore.delete(key);
  }
  // Still too big (a flood of distinct keys): drop the oldest insertions.
  let excess = memoryStore.size - MEMORY_MAX_KEYS;
  for (const key of memoryStore.keys()) {
    if (excess-- <= 0) break;
    memoryStore.delete(key);
  }
}

/** Test hook: number of live keys in the memory fallback. */
export function memoryRateLimitSize(): number {
  return memoryStore.size;
}

function isUpstashConfigured(): boolean {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? "";
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? "";
  return (
    url.length > 0 &&
    token.length > 0 &&
    !url.includes("your_") &&
    !token.includes("your_")
  );
}

function upstashHeaders(): HeadersInit {
  return { Authorization: `Bearer ${process.env.UPSTASH_REDIS_REST_TOKEN}` };
}

type UpstashPipelineEntry = { result?: unknown; error?: string };

/**
 * K-035: the middleware awaits this on every API request. Without a deadline a
 * hung Upstash connection stalled all traffic (25 s+ locally). On timeout the
 * call throws and checkRateLimit falls back to the in-process limiter.
 */
export const UPSTASH_TIMEOUT_MS = 400;

/**
 * Runs multiple Redis commands in a single Upstash REST pipeline round-trip.
 * Returns one entry per command (each may carry a `result` or an `error`).
 */
async function upstashPipeline(
  commands: (string | number)[][],
): Promise<UpstashPipelineEntry[] | null> {
  const base = process.env.UPSTASH_REDIS_REST_URL;
  if (!base) return null;

  const res = await fetch(`${base}/pipeline`, {
    method: "POST",
    headers: {
      ...upstashHeaders(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(commands),
    signal: AbortSignal.timeout(UPSTASH_TIMEOUT_MS),
  });
  if (!res.ok) return null;
  return (await res.json()) as UpstashPipelineEntry[];
}

function checkMemoryRateLimit(
  key: string,
  config: RateLimitConfig,
  now: number,
): RateLimitResult {
  memoryCallsSinceSweep += 1;
  if (memoryCallsSinceSweep >= MEMORY_SWEEP_EVERY || memoryStore.size > MEMORY_MAX_KEYS) {
    memoryCallsSinceSweep = 0;
    sweepMemoryStore(now);
  }

  const record = memoryStore.get(key);

  if (!record || now > record.resetTime) {
    memoryStore.set(key, { count: 1, resetTime: now + config.windowMs });
    return {
      allowed: true,
      remaining: config.requests - 1,
      limit: config.requests,
      resetMs: config.windowMs,
    };
  }

  record.count += 1;
  const allowed = record.count <= config.requests;
  return {
    allowed,
    remaining: Math.max(0, config.requests - record.count),
    limit: config.requests,
    resetMs: Math.max(0, record.resetTime - now),
  };
}

async function checkUpstashRateLimits(
  checks: readonly RateLimitCheck[],
): Promise<RateLimitResult[]> {
  // Fixed-window counters using only basic data commands (SET/INCR/PTTL/PEXPIRE),
  // which stay compatible with tokens that block EVAL/scripting. All counters
  // of one request share a single round trip.
  const pipe = await upstashPipeline(
    checks.flatMap(({ key, config }) => [
      // Opens the window with its expiry, so a new one needs no second trip.
      ["SET", `rl:${key}`, 0, "PX", config.windowMs, "NX"],
      ["INCR", `rl:${key}`],
      ["PTTL", `rl:${key}`],
    ]),
  );

  const windows = checks.map(({ key, config }, i) => {
    const incr = pipe?.[i * 3 + 1];
    const count = incr?.result;
    if (typeof count !== "number") {
      throw new Error(`Upstash rate-limit command failed: ${incr?.error ?? "no result"}`);
    }
    const ttl = pipe?.[i * 3 + 2]?.result;
    const ttlMs = typeof ttl === "number" ? ttl : -1;
    return { key, config, count, ttlMs, isNew: ttlMs < 0 };
  });

  // A counter without an expiry would block its owner forever: give it one.
  const fresh = windows.filter((w) => w.isNew);
  if (fresh.length > 0) {
    const expire = await upstashPipeline(
      fresh.map(({ key, config }) => ["PEXPIRE", `rl:${key}`, config.windowMs]),
    );
    const failed = expire?.find((entry) => entry.error);
    if (failed) throw new Error(`Upstash PEXPIRE failed: ${failed.error}`);
  }

  return windows.map(({ config, count, ttlMs, isNew }) => ({
    allowed: count <= config.requests,
    remaining: Math.max(0, config.requests - count),
    limit: config.requests,
    resetMs: isNew || ttlMs <= 0 ? config.windowMs : ttlMs,
  }));
}

/**
 * Distributed rate limit with Upstash REST. In production without Upstash, uses
 * a conservative per-instance memory cap (1/10 of configured limit). Callers may
 * set failClosedInProduction to deny requests when the shared store is down.
 */
export async function checkRateLimit(
  key: string,
  config: RateLimitConfig,
  options?: RateLimitOptions,
): Promise<RateLimitResult> {
  return checkRateLimits([{ key, config }], options);
}

/** Several counters for one request: allowed only when every one allows it. */
export async function checkRateLimits(
  checks: readonly RateLimitCheck[],
  options?: RateLimitOptions,
): Promise<RateLimitResult> {
  const results = await countAll(checks, options);
  // The refusal, or else the counter closest to its limit, speaks for all.
  return results.reduce((worst, next) => {
    if (worst.allowed !== next.allowed) return worst.allowed ? next : worst;
    return next.remaining < worst.remaining ? next : worst;
  });
}

async function countAll(
  checks: readonly RateLimitCheck[],
  options?: RateLimitOptions,
): Promise<RateLimitResult[]> {
  const now = Date.now();
  const isProduction = process.env.NODE_ENV === "production";
  let upstashFailed = false;

  if (isUpstashConfigured()) {
    try {
      return await checkUpstashRateLimits(checks);
    } catch (error) {
      upstashFailed = true;
      logger.error("rate-limit upstash error, falling back to memory", {
        error: error instanceof Error ? error.message : "unknown",
      });
    }
  } else if (isProduction) {
    upstashFailed = true;
    logger.error(
      "rate-limit upstash not configured in production, using memory fallback",
    );
  }

  return checks.map(({ key, config }) => {
    if (options?.failClosedInProduction && isProduction && upstashFailed) {
      return { allowed: false, remaining: 0, limit: config.requests, resetMs: config.windowMs };
    }
    // Keep a usable floor when Redis is down so auth refresh storms don't 429
    // the whole app on a single serverless instance.
    const memoryConfig =
      isProduction && upstashFailed
        ? { ...config, requests: Math.max(30, Math.ceil(config.requests / 3)) }
        : config;
    return checkMemoryRateLimit(key, memoryConfig, now);
  });
}

/**
 * Health probe for the Upstash rate-limit backend. Exercises the actual write
 * commands the limiter needs (INCR + PEXPIRE), so a read-only/underscoped token
 * is reported as unhealthy instead of passing a shallow PING check.
 */
export async function upstashHealth(): Promise<{
  configured: boolean;
  ok: boolean;
}> {
  if (!isUpstashConfigured()) {
    return { configured: false, ok: false };
  }
  try {
    const probe = await upstashPipeline([
      ["INCR", "rl:__healthprobe__"],
      ["PEXPIRE", "rl:__healthprobe__", 10000],
    ]);
    const ok =
      Array.isArray(probe) &&
      typeof probe[0]?.result === "number" &&
      !probe[0]?.error &&
      !probe[1]?.error;
    return { configured: true, ok };
  } catch {
    return { configured: true, ok: false };
  }
}
