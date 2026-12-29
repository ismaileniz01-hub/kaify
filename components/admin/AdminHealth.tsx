"use client";

import { useState } from "react";
import { SettingsGroup, SettingsPage } from "@/components/settings/SettingsKit";
import { apiGet, apiPost } from "@/lib/api/client";
import { formatDateTime } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import type { SelfHealSnapshot } from "@/lib/resilience/self-heal-report";
import { AdminLines } from "./AdminLines";
import { useAdminData } from "./use-admin-data";

/** Errors, stopped services and saving mode, with a way to switch them back on. */
export function AdminHealth() {
  const { t, lang } = useLang();
  const { data, setData, error, setError, reload } = useAdminData<SelfHealSnapshot>(
    "/api/admin/self-heal",
    "admin.self_heal.load_error",
  );
  const [busy, setBusy] = useState<"ai" | "recover" | null>(null);

  const run = async (kind: "ai" | "recover") => {
    setBusy(kind);
    setError(null);
    try {
      if (kind === "recover") await apiPost("/api/admin/self-heal", {});
      setData(await apiGet<SelfHealSnapshot>(`/api/admin/self-heal${kind === "ai" ? "?ai=1" : ""}`));
    } catch {
      setError(t(kind === "ai" ? "admin.self_heal.load_error" : "admin.self_heal.recover_error"));
    } finally {
      setBusy(null);
    }
  };

  return (
    <SettingsPage
      title={t("admin.home.health")}
      backHref="/admin"
      error={error}
      onDismissError={() => setError(null)}
      onRetry={reload}
    >
      {!data ? (
        error ? null : <div className="ink-skeleton st-hero-skeleton" aria-hidden />
      ) : (
        <>
          <SettingsGroup
            title={t("admin.self_heal.status")}
            tone={data.degraded.active ? "ember" : "maya"}
            note={t("admin.self_heal.time", { time: formatDateTime(data.timestamp, lang) })}
          >
            <AdminLines
              rows={[
                {
                  key: "degraded",
                  bad: data.degraded.active,
                  left: `${t("admin.self_heal.degraded")} ${t(
                    data.degraded.active ? "admin.self_heal.degraded_on" : "admin.self_heal.degraded_off",
                  )}`,
                  right: data.degraded.reason ?? undefined,
                },
              ]}
            />
          </SettingsGroup>
          <SettingsGroup title={t("admin.self_heal.circuits")} index={1}>
            <AdminLines
              empty={t("admin.self_heal.circuits.empty")}
              rows={data.circuits.map((circuit) => ({
                key: circuit.name,
                bad: circuit.open,
                left: circuit.name,
                right: `${t(circuit.open ? "admin.self_heal.circuit_open" : "admin.self_heal.circuit_closed")} ${t("admin.self_heal.circuit_fail", { count: circuit.failures })}`,
              }))}
            />
          </SettingsGroup>
          <SettingsGroup title={t("admin.self_heal.errors")} index={2}>
            <AdminLines
              empty={t("admin.self_heal.errors.empty")}
              rows={data.errorCounters.map((counter) => ({
                key: counter.key,
                left: counter.key,
                right: counter.count,
              }))}
            />
          </SettingsGroup>
          {data.aiReport ? (
            <SettingsGroup title={t("admin.self_heal.ai_report")} index={3} tone="kai">
              <pre className="ad-report">{data.aiReport}</pre>
            </SettingsGroup>
          ) : null}
          <div className="ad-buttons">
            <button
              type="button"
              className="ink-button ink-button--primary"
              disabled={busy !== null}
              onClick={() => void run("recover")}
            >
              {t(busy === "recover" ? "admin.self_heal.recovering" : "admin.self_heal.recover")}
            </button>
            {/* The report is a paid AI call, so it runs only when asked for. */}
            <button type="button" className="ink-button" disabled={busy !== null} onClick={() => void run("ai")}>
              {busy === "ai" ? t("common.loading") : t("admin.self_heal.refresh")}
            </button>
          </div>
        </>
      )}
    </SettingsPage>
  );
}
