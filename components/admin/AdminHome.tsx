"use client";

import {
  Activity,
  AlertTriangle,
  BadgePercent,
  BellRing,
  CheckCircle2,
  CircleDollarSign,
  FlaskConical,
  Handshake,
  MessageCircle,
  ScrollText,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { SettingsGroup, SettingsPage, SettingsRow, type Tone } from "@/components/settings/SettingsKit";
import { formatCurrency, formatNumber } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import type { AdminOverviewDTO } from "@/lib/services/cost-admin.service";
import { useAdminData } from "./use-admin-data";

export type AdminOverviewResponse = {
  overview: AdminOverviewDTO;
  supportWaiting: number | null;
  degraded: { active: boolean; reason?: string | null };
  circuits: { name: string; open: boolean }[];
  errorCounters: { key: string; count: number }[];
  env: Record<string, boolean>;
};

type Problem = { id: string; text: string; href: string };

/** What needs a person, most urgent first. Empty means nothing does. */
export function listProblems(
  data: AdminOverviewResponse,
  t: (key: string, params?: Record<string, string | number>) => string,
): Problem[] {
  const open = data.circuits.filter((circuit) => circuit.open).map((circuit) => circuit.name);
  const errors = data.errorCounters.reduce((sum, counter) => sum + counter.count, 0);
  const missing = Object.entries(data.env).filter(([, ready]) => !ready).map(([name]) => name);
  const problems: (Problem | false)[] = [
    data.degraded.active && {
      id: "degraded",
      text: t("admin.home.degraded", { reason: data.degraded.reason || "–" }),
      href: "/admin/self-heal",
    },
    open.length > 0 && {
      id: "circuits",
      text: t("admin.home.circuits", { names: open.join(", ") }),
      href: "/admin/self-heal",
    },
    errors > 0 && {
      id: "errors",
      text: t("admin.home.errors", { count: errors }),
      href: "/admin/self-heal",
    },
    Boolean(data.supportWaiting) && {
      id: "support",
      text: t("admin.home.waiting", { count: data.supportWaiting ?? 0 }),
      href: "/admin/support",
    },
    data.overview.openCostAlerts > 0 && {
      id: "alerts",
      text: t("admin.home.alerts", { count: data.overview.openCostAlerts }),
      href: "/admin/costs",
    },
    missing.length > 0 && {
      id: "missing",
      text: t("admin.home.missing", { names: missing.join(", ") }),
      href: "/admin/self-heal",
    },
  ];
  return problems.filter((problem): problem is Problem => problem !== false);
}

const MENU: { title: string; items: { id: string; href: string; icon: LucideIcon; tone: Tone }[] }[] = [
  {
    title: "admin.home.people",
    items: [
      { id: "support", href: "/admin/support", icon: MessageCircle, tone: "kai" },
      { id: "users", href: "/admin/users", icon: Users, tone: "leo" },
      { id: "broadcast", href: "/admin/notifications", icon: BellRing, tone: "ember" },
    ],
  },
  {
    title: "admin.home.growth",
    items: [
      { id: "referrals", href: "/admin/referrals", icon: Handshake, tone: "maya" },
      { id: "codes", href: "/admin/codes", icon: BadgePercent, tone: "gold" },
    ],
  },
  {
    title: "admin.home.system",
    items: [
      { id: "costs", href: "/admin/costs", icon: CircleDollarSign, tone: "gold" },
      { id: "health", href: "/admin/self-heal", icon: Activity, tone: "maya" },
      { id: "audit", href: "/admin/audit", icon: ScrollText, tone: "leo" },
      { id: "eval", href: "/admin/coach-eval", icon: FlaskConical, tone: "kai" },
    ],
  },
];

export function AdminHome() {
  const { t, lang } = useLang();
  const { data, error, setError, reload } = useAdminData<AdminOverviewResponse>(
    "/api/admin/overview",
    "admin.home.error",
  );
  const problems = data ? listProblems(data, t) : [];
  const o = data?.overview;

  return (
    <SettingsPage
      root
      title={t("admin.hub.title")}
      error={error}
      onDismissError={() => setError(null)}
      onRetry={reload}
    >
      <SettingsGroup title={t("admin.home.now")} tone={problems.length ? "ember" : "maya"}>
        {!data ? (
          <div className="ink-skeleton ad-loading" aria-hidden />
        ) : problems.length === 0 ? (
          <p className="ad-alert" data-state="ok">
            <CheckCircle2 className="h-5 w-5" strokeWidth={1.9} aria-hidden />
            {t("admin.home.ok")}
          </p>
        ) : (
          problems.map((problem) => (
            <Link key={problem.id} href={problem.href} className="ad-alert">
              <AlertTriangle className="h-5 w-5" strokeWidth={1.9} aria-hidden />
              {problem.text}
            </Link>
          ))
        )}
        <div className="ad-figures">
          <Figure label={t("admin.stats.users")}>{o ? formatNumber(o.usersTotal, lang) : "–"}</Figure>
          <Figure label={t("admin.stats.active_today")}>
            {o ? formatNumber(o.usersActiveToday, lang) : "–"}
          </Figure>
          <Figure label={t("admin.stats.ai_cost_today")}>
            {o ? formatCurrency(o.costTodayUsd, lang, "USD") : "–"}
          </Figure>
          <Figure label={t("admin.stats.quota_blocks")}>
            {o ? formatNumber(o.quotaBlocksToday, lang) : "–"}
          </Figure>
        </div>
      </SettingsGroup>

      {MENU.map((group, i) => (
        <SettingsGroup key={group.title} title={t(group.title)} index={i + 1}>
          {group.items.map(({ id, href, icon, tone }) => (
            <SettingsRow
              key={id}
              icon={icon}
              tone={tone}
              label={t(`admin.home.${id}`)}
              hint={t(`admin.home.${id}.hint`)}
              value={id === "support" && data?.supportWaiting ? String(data.supportWaiting) : undefined}
              href={href}
            />
          ))}
        </SettingsGroup>
      ))}
    </SettingsPage>
  );
}

export function Figure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="ad-figure">
      <span className="ink-figure">{children}</span>
      <span className="ink-meta">{label}</span>
    </div>
  );
}
