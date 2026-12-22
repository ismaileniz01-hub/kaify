import "server-only";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { logger } from "@/lib/logger";
import { evalCaseCount, runCoachEval } from "@/lib/kaios/eval/coach-eval";

export type CoachEvalRun = {
  id: string;
  status: "running" | "done" | "failed";
  progress: number;
  total: number;
  current: string | null;
  safetyFailures: number | null;
  reportMd: string | null;
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
};

/**
 * A run older than this is treated as dead (a deploy or restart cut it off).
 * A full run takes about 15 minutes.
 */
const STALE_MS = 40 * 60 * 1000;

type Row = {
  id: string;
  status: CoachEvalRun["status"];
  progress: number;
  total: number;
  current: string | null;
  safety_failures: number | null;
  report_md: string | null;
  error: string | null;
  started_at: string;
  finished_at: string | null;
};

function toRun(row: Row): CoachEvalRun {
  return {
    id: row.id,
    status: row.status,
    progress: row.progress,
    total: row.total,
    current: row.current,
    safetyFailures: row.safety_failures,
    reportMd: row.report_md,
    error: row.error,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
  };
}

/** admin_eval_runs is service-role only (no RLS policies): admin pages read it here. */
function evalRunsDb() {
  return createAdminSupabaseClient();
}

const COLUMNS = "id, status, progress, total, current, safety_failures, report_md, error, started_at, finished_at";

export async function latestCoachEvalRun(): Promise<CoachEvalRun | null> {
  const admin = evalRunsDb();
  const { data, error } = await admin
    .from("admin_eval_runs")
    .select(COLUMNS)
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`admin_eval_runs read: ${error.message}`);
  return data ? toRun(data as Row) : null;
}

export type StartResult = { started: true; run: CoachEvalRun } | { started: false; reason: "already_running" | "no_api_key" };

/**
 * Inserts a running row (the unique index allows only one) and returns it.
 * The caller runs `executeCoachEvalRun` after responding.
 */
export async function startCoachEvalRun(adminId: string): Promise<StartResult> {
  if (!process.env.ANTHROPIC_API_KEY?.trim()) return { started: false, reason: "no_api_key" };
  const admin = evalRunsDb();
  // A run cut off by a restart never finishes: close it so a new one can start.
  await admin
    .from("admin_eval_runs")
    .update({ status: "failed", error: "stopped (server restart)", finished_at: new Date().toISOString() })
    .eq("status", "running")
    .lt("started_at", new Date(Date.now() - STALE_MS).toISOString());
  const { data, error } = await admin
    .from("admin_eval_runs")
    .insert({ started_by: adminId, total: evalCaseCount(), status: "running" })
    .select(COLUMNS)
    .single();
  if (error) {
    if (error.code === "23505") return { started: false, reason: "already_running" };
    throw new Error(`admin_eval_runs insert: ${error.message}`);
  }
  return { started: true, run: toRun(data as Row) };
}

/** Runs both evals and keeps the row up to date. Never throws. */
export async function executeCoachEvalRun(runId: string): Promise<void> {
  const admin = evalRunsDb();
  type Patch = {
    status?: "done" | "failed";
    progress?: number;
    total?: number;
    current?: string | null;
    safety_failures?: number;
    report_md?: string;
    error?: string;
    finished_at?: string;
  };
  const update = async (patch: Patch) => {
    const { error } = await admin.from("admin_eval_runs").update(patch).eq("id", runId);
    if (error) logger.warn("[coach-eval] run update failed", { error: error.message });
  };
  try {
    const result = await runCoachEval({
      onProgress: (p) => update({ progress: p.done, total: p.total, current: p.label }),
    });
    await update({
      status: "done",
      report_md: result.report,
      safety_failures: result.safetyFailures,
      current: null,
      finished_at: new Date().toISOString(),
    });
  } catch (error) {
    logger.error("[coach-eval] run failed", { error: error instanceof Error ? error.message : "unknown" });
    await update({
      status: "failed",
      error: error instanceof Error ? error.message.slice(0, 500) : "unknown error",
      finished_at: new Date().toISOString(),
    });
  }
}
