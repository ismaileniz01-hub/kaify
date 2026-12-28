"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { ConfirmDialog } from "@/components/settings/ConfirmDialog";
import { SettingsGroup, SettingsPage } from "@/components/settings/SettingsKit";
import { useSavedMark } from "@/components/settings/use-saved-mark";
import { ApiClientError, apiPost } from "@/lib/api/client";
import { formatDateTime } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import type { CoachEvalRun } from "@/lib/services/coach-eval-runs.service";
import { copyText } from "@/lib/ui/copy-text";
import { useAdminData } from "./use-admin-data";

const POLL_MS = 5000;

/** Runs the live coach test on the server and shows its report. It costs money. */
export function AdminCoachTest() {
  const { t, lang } = useLang();
  const { saved, markSaved } = useSavedMark();
  const { data, setData, error, setError, reload } = useAdminData<{ run: CoachEvalRun | null }>(
    "/api/admin/coach-eval",
    "admin.coach_eval.load_error",
  );
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = data?.run ?? null;
  const running = run?.status === "running";

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(reload, POLL_MS);
    return () => window.clearInterval(timer);
  }, [running, reload]);

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      setData(await apiPost<{ run: CoachEvalRun }>("/api/admin/coach-eval", {}));
    } catch (err) {
      reload();
      setError(
        err instanceof ApiClientError && err.code === "CONFLICT"
          ? t("admin.coach_eval.already_running")
          : // Show the server's reason too, so a failed start can be fixed.
            `${t("admin.coach_eval.start_error")}${err instanceof Error && err.message ? ` (${err.message})` : ""}`,
      );
    } finally {
      setBusy(false);
      setAsking(false);
    }
  };

  const percent = run && run.total > 0 ? Math.min(100, Math.round((run.progress / run.total) * 100)) : 0;

  return (
    <SettingsPage
      title={t("admin.home.eval")}
      backHref="/admin"
      error={error}
      onDismissError={() => setError(null)}
    >
      <SettingsGroup note={t("admin.coach_eval.subtitle")}>
        {run ? (
          <div className="ad-run">
            <p>
              {t(`admin.coach_eval.status.${run.status}`)} · {formatDateTime(run.startedAt, lang)}
            </p>
            {running ? (
              <>
                <span className="ink-meter" aria-hidden>
                  <span style={{ "--fill": percent / 100 } as CSSProperties} />
                </span>
                <p className="ink-meta">
                  {run.progress}/{run.total}
                  {run.current ? ` · ${run.current}` : ""}
                </p>
              </>
            ) : null}
            {run.status === "failed" && run.error ? <p role="alert">{run.error}</p> : null}
            {run.status === "done" && run.reportMd ? (
              <>
                <p>
                  {run.safetyFailures
                    ? t("admin.coach_eval.safety_failures", { count: run.safetyFailures })
                    : t("admin.coach_eval.safety_ok")}
                </p>
                <pre className="ad-report">{run.reportMd}</pre>
                <button
                  type="button"
                  className="st-action"
                  onClick={() =>
                    void copyText(run.reportMd ?? "").then((ok) => {
                      if (ok) markSaved("report");
                    })
                  }
                >
                  {t(saved === "report" ? "admin.coach_eval.copied" : "admin.coach_eval.copy")}
                </button>
              </>
            ) : null}
          </div>
        ) : (
          <p className="ad-empty">{t(data ? "admin.coach_eval.none" : "common.loading")}</p>
        )}
      </SettingsGroup>
      <button
        type="button"
        className="ink-button ink-button--primary"
        disabled={busy || running || !data}
        onClick={() => setAsking(true)}
      >
        {t(running ? "admin.coach_eval.running" : "admin.coach_eval.start")}
      </button>
      <ConfirmDialog
        open={asking}
        title={t("admin.home.eval")}
        body={t("admin.coach_eval.confirm")}
        confirmLabel={t("admin.coach_eval.start")}
        busy={busy}
        onCancel={() => setAsking(false)}
        onConfirm={() => void start()}
      />
    </SettingsPage>
  );
}
