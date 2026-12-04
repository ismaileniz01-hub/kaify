import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { logger } from "@/lib/logger";
import type { Json } from "@/lib/types/database.types";

type ManifestTable =
  | "profiles"
  | "user_streaks"
  | "gem_ledger"
  | "chat_messages"
  | "analytics_daily"
  | "workout_plans"
  | "workout_sessions";

/** Critical tables included in daily DR manifest snapshots. */
export const BACKUP_MANIFEST_TABLES: readonly ManifestTable[] = [
  "profiles",
  "user_streaks",
  "gem_ledger",
  "chat_messages",
  "analytics_daily",
  "workout_plans",
  "workout_sessions",
] as const;

export type BackupManifest = {
  tables: Record<string, number | null>;
  storage: { avatarsObjectCount: number | null };
  migrations: { count: number | null; latestVersion: string | null };
  gitRelease: string | null;
};

export type BackupVerificationResult = {
  status: "ok" | "degraded" | "error";
  manifest: BackupManifest;
  errors: string[];
};

async function countTable(
  admin: ReturnType<typeof createAdminSupabaseClient>,
  table: ManifestTable,
): Promise<number | null> {
  const { count, error } = await admin.from(table).select("*", { count: "exact", head: true });
  if (error) {
    logger.warn("[backup] table count failed", { table, error: error.message });
    return null;
  }
  return count ?? 0;
}

/**
 * K-041: the manifest only counted rows; nothing compared it with the
 * previous run, so a mass delete or a bad restore went unnoticed. A table
 * that loses more than this share of its rows since the previous run (or
 * drops to zero) now fails that run, which the cron dead-man and the alert
 * webhook report. Comparing with the previous run (not the last good one)
 * means a legitimate purge alarms once instead of forever.
 */
export const MAX_ROW_DROP_RATIO = 0.2;

export function compareManifests(
  previous: Record<string, number | null> | null,
  current: Record<string, number | null>,
): string[] {
  if (!previous) return [];
  const drops: string[] = [];
  for (const [table, now] of Object.entries(current)) {
    const before = previous[table];
    if (typeof before !== "number" || typeof now !== "number" || before <= 0) continue;
    if (now === 0 || (before - now) / before > MAX_ROW_DROP_RATIO) {
      drops.push(`row_drop:${table}:${before}->${now}`);
    }
  }
  return drops;
}

async function previousCounts(
  admin: ReturnType<typeof createAdminSupabaseClient>,
): Promise<Record<string, number | null> | null> {
  const { data, error } = await admin
    .from("backup_verification_runs")
    .select("manifest")
    .order("ran_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    logger.warn("[backup] previous manifest read failed", { error: error.message });
    return null;
  }
  const manifest = data?.manifest as { tables?: Record<string, number | null> } | null;
  return manifest?.tables ?? null;
}

/**
 * Captures a daily DR manifest: row counts, storage probe, deploy SHA, and
 * compares the counts with the previous run.
 */
export async function runBackupVerification(): Promise<BackupVerificationResult> {
  const admin = createAdminSupabaseClient();
  const errors: string[] = [];
  const tables: Record<string, number | null> = {};

  for (const table of BACKUP_MANIFEST_TABLES) {
    tables[table] = await countTable(admin, table);
    if (tables[table] === null) errors.push(`count_failed:${table}`);
  }

  let avatarsObjectCount: number | null = null;
  try {
    const { data, error } = await admin.storage.from("avatars").list("", { limit: 1000 });
    if (error) errors.push(`storage_list:${error.message}`);
    else avatarsObjectCount = data?.length ?? 0;
  } catch (e) {
    errors.push(`storage_exception:${e instanceof Error ? e.message : "unknown"}`);
  }

  const manifest: BackupManifest = {
    tables,
    storage: { avatarsObjectCount },
    migrations: { count: null, latestVersion: null },
    gitRelease:
      process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.RAILWAY_GIT_COMMIT_SHA ?? null,
  };

  const drops = compareManifests(await previousCounts(admin), tables);
  errors.push(...drops);

  const failedCounts = Object.values(tables).filter((v) => v === null).length;
  let status: BackupVerificationResult["status"] = "ok";
  if (failedCounts === BACKUP_MANIFEST_TABLES.length || drops.length > 0) status = "error";
  else if (failedCounts > 0 || errors.length > 0) status = "degraded";
  if (drops.length > 0) logger.error("[backup] row counts dropped", { drops });

  return { status, manifest, errors };
}

export async function persistBackupVerification(
  result: BackupVerificationResult,
): Promise<void> {
  const admin = createAdminSupabaseClient();
  const { error } = await admin.from("backup_verification_runs").insert({
    status: result.status,
    migration_count: result.manifest.migrations.count,
    manifest: result.manifest as Json,
    detail: result.errors.length > 0 ? result.errors.join("; ") : null,
  });
  if (error) {
    logger.error("[backup] persist failed", { error: error.message });
    throw error;
  }
}
