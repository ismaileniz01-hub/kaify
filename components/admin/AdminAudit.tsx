"use client";

import { SettingsGroup, SettingsPage } from "@/components/settings/SettingsKit";
import { formatDateTime } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import type { AdminAuditRow } from "@/lib/services/audit.service";
import { AdminLines } from "./AdminLines";
import { useAdminData } from "./use-admin-data";

/** Every admin action, newest first. */
export function AdminAudit() {
  const { t, lang } = useLang();
  const { data, error, setError, reload } = useAdminData<{ items: AdminAuditRow[] }>(
    "/api/admin/audit?limit=100",
    "admin.home.error",
  );

  return (
    <SettingsPage
      title={t("admin.home.audit")}
      backHref="/admin"
      error={error}
      onDismissError={() => setError(null)}
      onRetry={reload}
    >
      {!data && !error ? <div className="ink-skeleton st-hero-skeleton" aria-hidden /> : null}
      {data ? (
        <SettingsGroup tone="leo" note={t("admin.audit.subtitle")}>
          <AdminLines
            empty={t("admin.audit.empty")}
            rows={data.items.map((row) => ({
              key: row.id,
              left: (
                <>
                  <strong>{row.action}</strong>
                  <br />
                  <span className="ink-meta">
                    {[
                      row.adminName,
                      row.targetType
                        ? `${row.targetType}${row.targetId ? ` ${row.targetId.slice(0, 8)}` : ""}`
                        : null,
                      row.ip,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </>
              ),
              right: formatDateTime(row.createdAt, lang),
            }))}
          />
        </SettingsGroup>
      ) : null}
    </SettingsPage>
  );
}
