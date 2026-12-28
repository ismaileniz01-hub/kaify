"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { SettingsGroup, SettingsPage } from "@/components/settings/SettingsKit";
import { apiGet } from "@/lib/api/client";
import { errorToMessage } from "@/lib/i18n/api-error";
import { formatDate } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import type { AdminPage, AdminUserRow } from "@/lib/services/admin.service";
import { tierLabel } from "./tier-label";
import { useAdminData } from "./use-admin-data";

const PAGE = 30;
const TYPING_MS = 350;

export function AdminUsers() {
  const { t, lang } = useLang();
  const [typed, setTyped] = useState("");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(typed.trim()), TYPING_MS);
    return () => window.clearTimeout(timer);
  }, [typed]);

  // One letter would match nearly everybody.
  const searching = query.length >= 2;
  const path = `/api/admin/users?limit=${PAGE}${searching ? `&q=${encodeURIComponent(query)}` : ""}`;
  const { data, setData, error, setError, loading, reload } = useAdminData<AdminPage<AdminUserRow>>(
    path,
    "admin.users.error",
  );
  const items = data?.items ?? [];
  const hasMore = !searching && items.length > 0 && items.length % PAGE === 0;

  const more = async () => {
    setBusy(true);
    try {
      const next = await apiGet<AdminPage<AdminUserRow>>(`${path}&offset=${items.length}`);
      const known = new Set(items.map((item) => item.id));
      setData({ ...next, items: [...items, ...next.items.filter((item) => !known.has(item.id))] });
    } catch (err) {
      setError(errorToMessage(err, t) || t("admin.users.error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsPage
      title={t("admin.home.users")}
      backHref="/admin"
      error={error}
      onDismissError={() => setError(null)}
      onRetry={reload}
    >
      <label className="st-search">
        <Search className="h-4 w-4" aria-hidden />
        <input
          type="search"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder={t("admin.users.search")}
          aria-label={t("admin.users.search")}
          autoCapitalize="none"
          autoCorrect="off"
        />
      </label>

      <SettingsGroup title={t(searching ? "admin.users.found" : "admin.users.newest")} tone="leo">
        {items.map((user) => (
          <Link key={user.id} href={`/admin/users/${user.id}`} className="st-row st-row--link">
            <span className="ad-initial" aria-hidden>
              {(user.displayName.trim()[0] ?? "?").toLocaleUpperCase()}
            </span>
            <span className="st-text">
              <span className="st-label">{user.displayName || t("admin.user.no_name")}</span>
              <span className="ink-meta">
                {user.onboardingStatus === "ACTIVE"
                  ? formatDate(user.createdAt, lang, { day: "numeric", month: "long", year: "numeric" })
                  : t("admin.user.not_finished")}
              </span>
            </span>
            <span className="st-plan">{tierLabel(user.tier, t)}</span>
          </Link>
        ))}
        {items.length === 0 ? (
          <p className="ad-empty">{loading ? t("common.loading") : t("admin.users.none")}</p>
        ) : null}
      </SettingsGroup>

      {hasMore ? (
        <button type="button" className="ink-button" disabled={busy} onClick={() => void more()}>
          {t("admin.users.more")}
        </button>
      ) : null}
    </SettingsPage>
  );
}
