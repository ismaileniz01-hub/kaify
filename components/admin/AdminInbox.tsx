"use client";

import Link from "next/link";
import { useEffect } from "react";
import { SettingsGroup, SettingsPage } from "@/components/settings/SettingsKit";
import { formatRelativeShort } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import type { AdminSupportTicketSummary } from "@/lib/services/support.service";
import { useAdminData } from "./use-admin-data";

const REFRESH_MS = 60_000;

/** Support inbox: who waits comes first, Premium members before the others. */
export function AdminInbox() {
  const { t, lang } = useLang();
  const { data, error, setError, reload } = useAdminData<{ tickets: AdminSupportTicketSummary[] }>(
    "/api/admin/support",
    "admin.support.error",
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") reload();
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [reload]);

  const tickets = data?.tickets ?? [];
  const groups = [
    { id: "waiting", items: tickets.filter((x) => x.waiting) },
    { id: "answered", items: tickets.filter((x) => !x.waiting && x.status === "open") },
    { id: "closed", items: tickets.filter((x) => x.status === "closed") },
  ].filter((group) => group.items.length > 0);

  return (
    <SettingsPage
      title={t("admin.home.support")}
      backHref="/admin"
      error={error}
      onDismissError={() => setError(null)}
      onRetry={reload}
    >
      {!data && !error ? <div className="ink-skeleton st-hero-skeleton" aria-hidden /> : null}
      {data && tickets.length === 0 ? <p className="ad-empty">{t("admin.support.empty")}</p> : null}
      {groups.map((group, i) => (
        <SettingsGroup
          key={group.id}
          title={`${t(`admin.support.${group.id}`)} (${group.items.length})`}
          index={i}
          tone={group.id === "waiting" ? "ember" : "kai"}
        >
          {group.items.map((ticket) => (
            <Link key={ticket.id} href={`/admin/support/${ticket.id}`} className="st-row st-row--link">
              <span className="ad-initial" data-waiting={ticket.waiting} aria-hidden>
                {(ticket.userName[0] ?? "?").toLocaleUpperCase()}
              </span>
              <span className="st-text">
                <span className="st-label">{ticket.userName}</span>
                <span className="ink-meta ad-one-line">{ticket.lastMessage}</span>
                <span className="ink-meta">
                  {ticket.premium ? "Premium · " : null}
                  {t(`support.topic.${ticket.topic}`)} · {formatRelativeShort(ticket.updatedAt, lang, t)}
                </span>
              </span>
            </Link>
          ))}
        </SettingsGroup>
      ))}
    </SettingsPage>
  );
}
