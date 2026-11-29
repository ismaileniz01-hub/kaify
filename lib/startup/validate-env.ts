import { logger } from "@/lib/logger";
import { getSupabasePublicEnv, getSupabaseServerEnv } from "@/lib/supabase/env";

export class CriticalEnvironmentError extends Error {
  constructor(readonly problems: readonly string[]) {
    super(`Critical environment validation failed (${problems.length} problem(s))`);
    this.name = "CriticalEnvironmentError";
  }
}

/**
 * Boot-time environment validation.
 *
 * Runs once per cold start (from instrumentation `register`). Surfaces
 * misconfiguration in logs immediately instead of as a first-request 500.
 * Critical production checks MUST be collected before the critical-error log
 * so missing secrets are never silently downgraded to soft warnings.
 */
export function validateEnvAtBoot(): void {
  const problems: string[] = [];

  try {
    getSupabasePublicEnv();
  } catch (error) {
    problems.push(
      `supabase public env: ${error instanceof Error ? error.message : "invalid"}`,
    );
  }

  try {
    getSupabaseServerEnv();
  } catch (error) {
    problems.push(
      `supabase server env: ${error instanceof Error ? error.message : "invalid"}`,
    );
  }

  // Soft checks — degraded features rather than hard outages.
  const softVars: Record<string, string | undefined> = {
    UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
    CRON_SECRET: process.env.CRON_SECRET,
    CSRF_SECRET: process.env.CSRF_SECRET,
    ADMIN_HUB_PASSWORD: process.env.ADMIN_HUB_PASSWORD,
    ADMIN_HUB_SECRET: process.env.ADMIN_HUB_SECRET,
    PADDLE_NOTIFICATION_WEBHOOK_SECRET:
      process.env.PADDLE_NOTIFICATION_WEBHOOK_SECRET,
  };
  const missingSoft = Object.entries(softVars)
    .filter(([, v]) => !v || v.includes("your_"))
    .map(([k]) => k);

  const isProd =
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL_ENV === "production" ||
    process.env.VERCEL_ENV === "preview";
  const hasUpstash =
    process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN;

  // Production-critical checks — collect BEFORE any critical log.
  if (isProd && !hasUpstash) {
    problems.push(
      "UPSTASH_REDIS_REST_URL/TOKEN missing in production (rate limits fail-closed)",
    );
  }
  if (isProd && (!process.env.CRON_SECRET || process.env.CRON_SECRET.includes("your_"))) {
    problems.push("CRON_SECRET missing or placeholder in production");
  }
  if (isProd && (!process.env.CSRF_SECRET || process.env.CSRF_SECRET.includes("your_"))) {
    problems.push("CSRF_SECRET missing or placeholder in production/preview");
  }
  if (isProd && !process.env.ADMIN_EMAIL?.trim()) {
    problems.push("ADMIN_EMAIL missing in production/preview (hub allowlist fail-closed)");
  }
  if (isProd && !process.env.ADMIN_HUB_PASSWORD?.trim()) {
    problems.push("ADMIN_HUB_PASSWORD missing in production/preview");
  }
  if (
    isProd &&
    (!process.env.ADMIN_HUB_SECRET?.trim() ||
      process.env.ADMIN_HUB_SECRET.includes("your_"))
  ) {
    problems.push("ADMIN_HUB_SECRET missing in production/preview");
  }
  const usable = (v: string | undefined) => Boolean(v?.trim()) && !v!.includes("your_");
  const paddleWebhook = usable(process.env.PADDLE_NOTIFICATION_WEBHOOK_SECRET);
  const creemSelected =
    process.env.NEXT_PUBLIC_BILLING_PROVIDER?.trim().toLowerCase() === "creem";
  if (isProd && !creemSelected && !paddleWebhook) {
    problems.push(
      "PADDLE_NOTIFICATION_WEBHOOK_SECRET missing in production/preview",
    );
  }
  if (
    isProd &&
    creemSelected &&
    (!usable(process.env.CREEM_API_KEY) || !usable(process.env.CREEM_WEBHOOK_SECRET))
  ) {
    problems.push(
      "CREEM_API_KEY / CREEM_WEBHOOK_SECRET missing in production/preview (NEXT_PUBLIC_BILLING_PROVIDER=creem)",
    );
  }
  if (
    process.env.NODE_ENV === "production" &&
    process.env.DAILY_CHEST_LIMIT_ENABLED === "false"
  ) {
    problems.push("DAILY_CHEST_LIMIT_ENABLED=false is forbidden in production");
  }

  if (problems.length > 0) {
    logger.error("env validation failed (critical)", { problems });
    if (isProd) {
      throw new CriticalEnvironmentError(problems);
    }
  }
  if (missingSoft.length > 0) {
    logger.warn("env validation: optional vars missing/placeholder", {
      missing: missingSoft,
    });
  }

  if (problems.length === 0 && missingSoft.length === 0) {
    logger.info("env validation passed");
  }
}
