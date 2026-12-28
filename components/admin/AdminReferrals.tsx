"use client";

import { Handshake } from "lucide-react";
import { SettingsGroup, SettingsPage, SettingsRow } from "@/components/settings/SettingsKit";
import { formatDate } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import type { AdminPage, AdminReferralRow } from "@/lib/services/admin.service";
import { useAdminData } from "./use-admin-data";

/** Who invited whom, newest first. */
export function AdminReferrals() {
  const { t, lang } = useLang();
  const { data, error, setError, reload } = useAdminData<AdminPage<AdminReferralRow>>(
    "/api/admin/referrals?limit=100",
    "admin.home.error",
  );
  const nameless = t("admin.user.no_name");

  return (
    <SettingsPage
      title={t("admin.home.referrals")}
      backHref="/admin"
      error={error}
      onDismissError={() => setError(null)}
      onRetry={reload}
    >
      {!data && !error ? <div className="ink-skeleton st-hero-skeleton" aria-hidden /> : null}
      {data ? (
        <SettingsGroup tone="maya">
          {data.items.map((row) => (
            <SettingsRow
              key={row.id}
              icon={Handshake}
              tone="maya"
              label={t("admin.referrals.line", {
                from: row.referrerName || nameless,
                to: row.referredName || nameless,
              })}
              hint={[
                formatDate(row.createdAt, lang, { day: "numeric", month: "long", year: "numeric" }),
                row.code,
                row.discountApplied ? t("admin.referrals.discount") : null,
              ]
                .filter(Boolean)
                .join(" · ")}
              href={`/admin/users/${row.referredId}`}
            />
          ))}
          {data.items.length === 0 ? <p className="ad-empty">{t("admin.referrals.empty")}</p> : null}
        </SettingsGroup>
      ) : null}
    </SettingsPage>
  );
}
