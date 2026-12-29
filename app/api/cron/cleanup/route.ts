import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { defineCronRoute } from "@/lib/api/route-handler";
import { recordCronRun } from "@/lib/services/cron-monitor.service";
import {
  persistBackupVerification,
  runBackupVerification,
} from "@/lib/services/backup-verification.service";
import { logger } from "@/lib/logger";
import { runFieldEncryptionBackfill } from "@/lib/services/field-encryption-backfill.service";
import { runSafetyFactsBackfill } from "@/lib/services/safety-facts-backfill.service";
import { runCoachMemoryMaintenance } from "@/lib/services/coach-memory.service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** GET /api/cron/cleanup — daily maintenance + DR manifest (Vercel Cron). */
export const GET = defineCronRoute("/api/cron/cleanup", async () => {
  try {
    const backupResult = await runBackupVerification();
    await persistBackupVerification(backupResult);
    await recordCronRun("backup-verification", backupResult.status === "error" ? "error" : "ok", {
      status: backupResult.status,
      migrationVersion: backupResult.manifest.migrations.latestVersion,
    });

    const admin = createAdminSupabaseClient();
    const { data: deletedKeys } = await admin
      .from("idempotency_keys")
      .delete()
      .lt("expires_at", new Date().toISOString())
      .select("id");

    const stuckCutoff = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { data: recoveredStuck } = await admin
      .from("idempotency_keys")
      .delete()
      .eq("status", "in_progress")
      .lt("created_at", stuckCutoff)
      .select("id");

    // Encrypt rows stored before DATA_ENCRYPTION_KEY was set (no-op without a key).
    const fieldEncryption = await runFieldEncryptionBackfill(admin, 15_000).catch((error) => {
      logger.warn("cron.cleanup field encryption backfill failed", {
        error: error instanceof Error ? error.message : "unknown",
      });
      return null;
    });

    // Move allergies, injuries and health limits told before user_safety_facts
    // existed into it (idempotent; nothing left to do once complete).
    const safetyFacts = await runSafetyFactsBackfill(admin, 10_000).catch((error) => {
      logger.warn("cron.cleanup safety facts backfill failed", {
        error: error instanceof Error ? error.message : "unknown",
      });
      return null;
    });

    // Coach memory: cards for chat sessions nobody came back after, and
    // month summaries for cards about to expire.
    const coachMemory = await runCoachMemoryMaintenance(admin, 12_000).catch((error) => {
      logger.warn("cron.cleanup coach memory failed", {
        error: error instanceof Error ? error.message : "unknown",
      });
      return null;
    });

    const payload = {
      ranAt: new Date().toISOString(),
      backup: {
        status: backupResult.status,
        migrationVersion: backupResult.manifest.migrations.latestVersion,
        errors: backupResult.errors,
      },
      results: {
        expiredIdempotencyKeysDeleted: deletedKeys?.length ?? 0,
        stuckIdempotencyKeysRecovered: recoveredStuck?.length ?? 0,
        ...(fieldEncryption?.enabled ? { fieldEncryption } : {}),
        ...(safetyFacts && (safetyFacts.added > 0 || !safetyFacts.complete)
          ? { safetyFacts }
          : {}),
        ...(coachMemory && (coachMemory.extracted > 0 || coachMemory.compacted > 0)
          ? { coachMemory }
          : {}),
      },
    };

    await recordCronRun("cleanup", "ok", payload.results);

    return payload;
  } catch (error) {
    await recordCronRun("cleanup", "error", {
      message: error instanceof Error ? error.message : "unknown",
    });
    throw error;
  }
});
