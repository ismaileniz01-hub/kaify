import type { Json } from "@/lib/types/database.types";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { logger } from "@/lib/logger";

export type CronJobName =
  | "cleanup"
  | "cost-check"
  | "self-recovery"
  | "notifications"
  | "retention-purge"
  | "outbox"
  | "leaderboard-snapshot"
  | "backup-verification";

export type CronRunStatus = "ok" | "error";

/**
 * K-059: every job we expect to run, with the age after which it counts as
 * missing (about two missed runs). A job that never ran used to be invisible
 * because only jobs with a heartbeat row were checked, and every job shared
 * one 26 h threshold although some run every 15 minutes.
 */
export const EXPECTED_CRON_JOBS: Record<CronJobName, number> = {
  "leaderboard-snapshot": 1, // every 15 min
  "self-recovery": 1, // every 15 min
  outbox: 3, // hourly
  notifications: 3, // hourly
  "cost-check": 13, // every 6 h
  cleanup: 26, // daily
  "backup-verification": 26, // daily
  "retention-purge": 24 * 8, // weekly
};

/** Records a cron heartbeat (service_role RPC). */
export async function recordCronRun(
  jobName: CronJobName,
  status: CronRunStatus,
  detail?: Record<string, unknown>,
): Promise<void> {
  try {
    const admin = createAdminSupabaseClient();
    const { error } = await admin.rpc("record_cron_run", {
      p_job_name: jobName,
      p_status: status,
      p_detail: (detail ?? null) as Json,
    });
    if (error) {
      logger.warn("[cron-monitor] record failed", {
        jobName,
        error: error.message,
      });
    }
  } catch (error) {
    logger.warn("[cron-monitor] record exception", {
      jobName,
      error: error instanceof Error ? error.message : "unknown",
    });
  }
}

export type CronJobSnapshot = {
  jobName: string;
  lastRunAt: string;
  lastStatus: CronRunStatus;
  stale: boolean;
  staleHours: number;
  /** True for an expected job with no heartbeat at all. */
  neverRan?: boolean;
};

/**
 * Returns cron heartbeats. Expected jobs use their own threshold; unknown
 * jobs use maxAgeHours. Expected jobs without a heartbeat are reported as
 * stale with neverRan. A failed read throws so the caller can alert.
 */
export async function getCronSnapshots(
  maxAgeHours = 26,
): Promise<CronJobSnapshot[]> {
  const admin = createAdminSupabaseClient();
  const { data, error } = await admin
    .from("cron_job_runs")
    .select("job_name, last_run_at, last_status")
    .order("job_name");

  if (error) {
    logger.warn("[cron-monitor] snapshot read failed", { error: error.message });
    throw new Error(`cron snapshot read failed: ${error.message}`);
  }

  const now = Date.now();
  const thresholds = EXPECTED_CRON_JOBS as Record<string, number>;

  const seen = new Set<string>();
  const snapshots: CronJobSnapshot[] = (data ?? []).map((row) => {
    seen.add(row.job_name);
    const lastRunAt = row.last_run_at ?? new Date(0).toISOString();
    const ageMs = now - new Date(lastRunAt).getTime();
    const staleHours = Math.round(ageMs / (60 * 60 * 1000));
    const limitHours = thresholds[row.job_name] ?? maxAgeHours;
    return {
      jobName: row.job_name,
      lastRunAt,
      lastStatus: row.last_status as CronRunStatus,
      stale: ageMs > limitHours * 60 * 60 * 1000,
      staleHours,
    };
  });
  for (const jobName of Object.keys(EXPECTED_CRON_JOBS)) {
    if (seen.has(jobName)) continue;
    snapshots.push({
      jobName,
      lastRunAt: new Date(0).toISOString(),
      lastStatus: "error",
      stale: true,
      staleHours: Math.round(now / (60 * 60 * 1000)),
      neverRan: true,
    });
  }
  return snapshots;
}
