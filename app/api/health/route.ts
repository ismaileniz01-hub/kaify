import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getCircuitSnapshots } from "@/lib/ai/circuit-breaker";
import { upstashHealth } from "@/lib/rate-limit";
import { verifyCronSecret } from "@/lib/api/cron-auth";
import { defineRouteRaw } from "@/lib/api/route-handler";
import { logger } from "@/lib/logger";
import { isFieldEncryptionEnabled } from "@/lib/security/field-crypto";
import { getDegradedState } from "@/lib/resilience/degraded-mode";
import { getCronSnapshots } from "@/lib/services/cron-monitor.service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type CheckState = "ok" | "degraded" | "down" | "skipped";

type HealthCheck = {
  status: CheckState;
  detail?: string;
};

type HealthBody = {
  status: "ok" | "degraded";
  timestamp: string;
  checks: {
    database: HealthCheck;
    storage: HealthCheck;
    rateLimiter: HealthCheck;
    ai: HealthCheck;
    degradedMode: HealthCheck;
    cron: HealthCheck;
    fieldEncryption: HealthCheck;
  };
};

const CHECK_TIMEOUT_MS = 3_000;

function withTimeout<T>(promise: Promise<T>, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), CHECK_TIMEOUT_MS)),
  ]);
}

type ErrorResult = { error: { message: string } | null };

async function checkDatabase(): Promise<HealthCheck> {
  try {
    const admin = createAdminSupabaseClient();
    const probe: Promise<ErrorResult> = Promise.resolve(
      admin
        .from("profiles")
        .select("id")
        .limit(1)
        .then((r) => ({ error: r.error ? { message: r.error.message } : null })),
    );
    const { error } = await withTimeout<ErrorResult>(probe, {
      error: { message: "timeout" },
    });
    return error ? { status: "down", detail: error.message } : { status: "ok" };
  } catch (error) {
    return { status: "down", detail: error instanceof Error ? error.message : "unknown" };
  }
}

async function checkStorage(): Promise<HealthCheck> {
  try {
    const admin = createAdminSupabaseClient();
    const probe: Promise<ErrorResult> = Promise.resolve(
      admin.storage
        .from("avatars")
        .list("", { limit: 1 })
        .then((r) => ({ error: r.error ? { message: r.error.message } : null })),
    );
    const { error } = await withTimeout<ErrorResult>(probe, {
      error: { message: "timeout" },
    });
    return error ? { status: "degraded", detail: error.message } : { status: "ok" };
  } catch (error) {
    return { status: "degraded", detail: error instanceof Error ? error.message : "unknown" };
  }
}

async function checkRateLimiter(): Promise<HealthCheck> {
  const health = await withTimeout(upstashHealth(), { configured: true, ok: false });
  if (!health.configured) {
    return {
      status: process.env.NODE_ENV === "production" ? "down" : "skipped",
      detail: "Upstash not configured",
    };
  }
  return health.ok ? { status: "ok" } : { status: "down", detail: "ping failed" };
}

async function checkDegradedMode(): Promise<HealthCheck> {
  try {
    const state = await getDegradedState();
    if (!state.active) return { status: "ok" };
    return {
      status: "degraded",
      detail: state.reason ?? "active since " + (state.since ?? "unknown"),
    };
  } catch (error) {
    return {
      status: "skipped",
      detail: error instanceof Error ? error.message : "unknown",
    };
  }
}

function checkAi(): HealthCheck {
  const snapshots = getCircuitSnapshots();
  const open = snapshots.filter((s) => s.open).map((s) => s.provider);
  if (open.length === snapshots.length && snapshots.length > 0) {
    return { status: "down", detail: `all providers open: ${open.join(", ")}` };
  }
  if (open.length > 0) {
    return { status: "degraded", detail: `open: ${open.join(", ")}` };
  }
  return { status: "ok" };
}

/** Chat text and health notes are stored unencrypted without a valid key. */
function checkFieldEncryption(): HealthCheck {
  if (isFieldEncryptionEnabled()) return { status: "ok" };
  return {
    status: process.env.NODE_ENV === "production" ? "down" : "skipped",
    detail: "DATA_ENCRYPTION_KEY missing or malformed",
  };
}

async function checkCron(): Promise<HealthCheck> {
  try {
    const jobs = await withTimeout(getCronSnapshots(), []);
    const late = jobs.filter((j) => j.stale || j.lastStatus === "error").map((j) => j.jobName);
    return late.length > 0 ? { status: "degraded", detail: `late or failing: ${late.join(", ")}` } : { status: "ok" };
  } catch (error) {
    return { status: "degraded", detail: error instanceof Error ? error.message : "unknown" };
  }
}

/**
 * K-060: the anonymous probe answered "ok" without looking at anything, so an
 * uptime monitor could not see a database outage. It now carries a real
 * database check, cached per instance so the public endpoint cannot be used
 * to amplify load. Details stay behind CRON_SECRET.
 *
 * Two modes:
 *  - GET /api/health               liveness: 200 while the process serves; the
 *    body says whether the database answers. The Railway deploy healthcheck
 *    and CI use this, so a Supabase blip does not block a deploy.
 *  - GET /api/health?probe=ready   readiness: 503 when the database is down.
 *    Point an external uptime monitor here.
 */
const PUBLIC_CACHE_MS = 30_000;
let publicCache: { at: number; databaseUp: boolean } | null = null;

async function publicDatabaseUp(): Promise<boolean> {
  const now = Date.now();
  if (publicCache && now - publicCache.at < PUBLIC_CACHE_MS) return publicCache.databaseUp;
  const database = await checkDatabase();
  publicCache = { at: now, databaseUp: database.status !== "down" };
  if (!publicCache.databaseUp) logger.error("public health: database down", { detail: database.detail });
  return publicCache.databaseUp;
}

function isAuthorizedForDetail(request: Request): boolean {
  return verifyCronSecret(request);
}

/**
 * GET /api/health
 *
 * Anonymous callers get liveness, or readiness with ?probe=ready (one cached
 * database check, no details). Full dependency checks require CRON_SECRET.
 */
export const GET = defineRouteRaw(
  { route: "GET /api/health", auth: "none" },
  async ({ request }) => {
    const detailed = isAuthorizedForDetail(request);

    if (!detailed) {
      const up = await publicDatabaseUp();
      const readiness = new URL(request.url).searchParams.get("probe") === "ready";
      return new Response(
        JSON.stringify({
          status: readiness ? (up ? "ok" : "down") : "ok",
          database: up ? "ok" : "down",
          timestamp: new Date().toISOString(),
        }),
        {
          status: readiness && !up ? 503 : 200,
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": "no-store",
          },
        },
      );
    }

    const [database, storage, rateLimiter, degradedMode, cron] = await Promise.all([
      checkDatabase(),
      checkStorage(),
      checkRateLimiter(),
      checkDegradedMode(),
      checkCron(),
    ]);
    const ai = checkAi();

    const fieldEncryption = checkFieldEncryption();

    const checks = { database, storage, rateLimiter, ai, degradedMode, cron, fieldEncryption };
    const critical: CheckState[] = [database.status, rateLimiter.status];
    const isDown = critical.includes("down");
    const anyImpaired = Object.values(checks).some(
      (c) => c.status === "down" || c.status === "degraded",
    );

    if (isDown) {
      logger.error("health check critical failure", { checks });
    } else if (anyImpaired) {
      logger.warn("health check impaired", { checks });
    }

    const body: HealthBody = {
      status: isDown ? "degraded" : "ok",
      timestamp: new Date().toISOString(),
      checks,
    };

    return new Response(JSON.stringify(body), {
      status: isDown ? 503 : 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    });
  },
);
