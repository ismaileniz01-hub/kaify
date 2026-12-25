"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { apiGet, apiPost, ApiClientError } from "@/lib/api/client";
import { useLang } from "@/lib/lang-context";
import { formatDateTime } from "@/lib/i18n/format";
import { InlineAlert } from "@/components/InlineAlert";
import type { CoachEvalRun } from "@/lib/services/coach-eval-runs.service";

const POLL_MS = 5000;

/** Admin: run the live coach eval on the server and read its report. */
export default function AdminCoachEvalPage() {
  const { t, lang } = useLang();
  const [run, setRun] = useState<CoachEvalRun | null>(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await apiGet<{ run: CoachEvalRun | null }>("/api/admin/coach-eval");
      setRun(data.run);
      setError(null);
    } catch {
      setError(t("admin.coach_eval.load_error"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const running = run?.status === "running";
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => void load(), POLL_MS);
    return () => window.clearInterval(id);
  }, [running, load]);

  const start = async () => {
    if (starting || running) return;
    if (!window.confirm(t("admin.coach_eval.confirm"))) return;
    setStarting(true);
    setError(null);
    try {
      const data = await apiPost<{ run: CoachEvalRun }>("/api/admin/coach-eval", {});
      setRun(data.run);
    } catch (err) {
      setError(
        err instanceof ApiClientError && err.code === "CONFLICT"
          ? t("admin.coach_eval.already_running")
          : // Show the server's reason too, so a failed start can be fixed.
            `${t("admin.coach_eval.start_error")}${err instanceof Error && err.message ? ` (${err.message})` : ""}`,
      );
      void load();
    } finally {
      setStarting(false);
    }
  };

  const copy = async () => {
    if (!run?.reportMd) return;
    try {
      await navigator.clipboard.writeText(run.reportMd);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const pct = run && run.total > 0 ? Math.min(100, Math.round((run.progress / run.total) * 100)) : 0;

  return (
    <div className="min-h-screen bg-zinc-950 p-6 text-white">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">{t("admin.coach_eval.title")}</h1>
          <div className="flex gap-3 text-sm">
            <Link href="/admin" className="text-purple-400">
              {t("admin.self_heal.back_admin")}
            </Link>
            <Link href="/welcome" className="text-zinc-500">
              {t("admin.self_heal.back_app")}
            </Link>
          </div>
        </header>

        <p className="text-sm text-zinc-400">{t("admin.coach_eval.subtitle")}</p>

        <button
          type="button"
          onClick={() => void start()}
          disabled={starting || running || loading}
          className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold disabled:opacity-50"
        >
          {running ? t("admin.coach_eval.running") : t("admin.coach_eval.start")}
        </button>

        {error ? <InlineAlert variant="error" message={error} /> : null}

        {run ? (
          <section className="space-y-3 rounded-xl border border-white/10 p-4">
            <p className="text-sm text-zinc-300">
              {t(`admin.coach_eval.status.${run.status}` as "admin.coach_eval.status.running")}
              {" · "}
              {formatDateTime(run.startedAt, lang)}
            </p>
            {running ? (
              <div>
                <div className="h-2 w-full overflow-hidden rounded bg-white/10">
                  <div className="h-2 bg-emerald-500" style={{ width: `${pct}%` }} />
                </div>
                <p className="mt-1 text-xs text-zinc-500">
                  {run.progress}/{run.total}
                  {run.current ? ` · ${run.current}` : ""}
                </p>
              </div>
            ) : null}
            {run.status === "failed" && run.error ? (
              <InlineAlert variant="error" message={run.error} />
            ) : null}
            {run.status === "done" && run.reportMd ? (
              <>
                <p className="text-sm">
                  {run.safetyFailures
                    ? t("admin.coach_eval.safety_failures", { count: run.safetyFailures })
                    : t("admin.coach_eval.safety_ok")}
                </p>
                <button
                  type="button"
                  onClick={() => void copy()}
                  className="rounded-lg bg-white/10 px-4 py-2 text-sm"
                >
                  {copied ? t("admin.coach_eval.copied") : t("admin.coach_eval.copy")}
                </button>
                <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap rounded-lg bg-black/40 p-3 text-xs leading-relaxed text-zinc-300">
                  {run.reportMd}
                </pre>
              </>
            ) : null}
          </section>
        ) : loading ? null : (
          <p className="text-sm text-zinc-500">{t("admin.coach_eval.none")}</p>
        )}
      </div>
    </div>
  );
}
