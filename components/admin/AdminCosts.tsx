"use client";

import { useState } from "react";
import { SettingsGroup, SettingsPage } from "@/components/settings/SettingsKit";
import { apiPatch } from "@/lib/api/client";
import { formatCurrency, formatDate, formatDateTime, formatNumber } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import type {
  CacheByOperationRow,
  CacheHitStatsDTO,
  CostAlertRow,
  CostByUserRow,
  CostSummaryDTO,
  QuotaEventRow,
} from "@/lib/services/cost-admin.service";
import { Figure } from "./AdminHome";
import { AdminLines } from "./AdminLines";
import { useAdminData } from "./use-admin-data";

type CostsResponse = {
  summary: CostSummaryDTO;
  byUser: CostByUserRow[];
  quotaEvents: QuotaEventRow[];
  alerts: CostAlertRow[];
  cacheStats: CacheHitStatsDTO;
  cacheByOperation?: CacheByOperationRow[];
};

const PERIODS = [1, 7, 30] as const;

/** What the AI costs: by day, by service, by feature and by member. */
export function AdminCosts() {
  const { t, lang } = useLang();
  const [days, setDays] = useState<(typeof PERIODS)[number]>(7);
  const { data, error, setError, reload } = useAdminData<CostsResponse>(
    `/api/admin/costs?days=${days}`,
    "admin.home.error",
  );
  const usd = (value: number) => formatCurrency(value, lang, "USD");
  const count = (value: number) => formatNumber(value, lang);
  const summary = data?.summary;

  const acknowledge = async (alertId: string) => {
    try {
      await apiPatch("/api/admin/costs", { alertId });
      reload();
    } catch {
      setError(t("admin.home.error"));
    }
  };

  return (
    <SettingsPage
      title={t("admin.home.costs")}
      backHref="/admin"
      error={error}
      onDismissError={() => setError(null)}
      onRetry={reload}
    >
      <div className="hc-topics" role="group" aria-label={t("admin.home.costs")}>
        {PERIODS.map((period) => (
          <button
            key={period}
            type="button"
            className="hc-topic"
            aria-pressed={days === period}
            onClick={() => setDays(period)}
          >
            {t(`admin.costs.days_${period}`)}
          </button>
        ))}
      </div>

      {!data || !summary ? (
        error ? null : <div className="ink-skeleton st-hero-skeleton" aria-hidden />
      ) : (
        <>
          <SettingsGroup tone="gold">
            <div className="ad-figures">
              <Figure label={t("admin.costs.stat.today_usd")}>{usd(summary.today.estimated_usd)}</Figure>
              <Figure label={t("admin.costs.stat.today_tokens")}>{count(summary.today.total_tokens)}</Figure>
              <Figure label={t("admin.costs.stat.period_usd", { days })}>
                {usd(summary.period.estimated_usd)}
              </Figure>
              <Figure label={t("admin.costs.stat.period_calls", { days })}>{count(summary.period.calls)}</Figure>
            </div>
          </SettingsGroup>

          <SettingsGroup title={t("admin.costs.alerts")} index={1} tone="ember">
            <AdminLines
              empty={t("admin.costs.alerts.empty")}
              rows={data.alerts.map((alert) => ({
                key: alert.id,
                bad: alert.severity === "critical" && !alert.acknowledged,
                left: `${alert.alert_type}: ${alert.message}`,
                right: alert.acknowledged ? undefined : (
                  <button type="button" className="st-action" onClick={() => void acknowledge(alert.id)}>
                    {t("admin.costs.alerts.ack")}
                  </button>
                ),
              }))}
            />
          </SettingsGroup>

          <SettingsGroup title={t("admin.costs.daily_trend")} index={2}>
            <AdminLines
              rows={(summary.daily ?? []).map((day) => ({
                key: day.date,
                left: formatDate(day.date, lang, { day: "numeric", month: "long" }),
                right: t("admin.costs.daily_line", {
                  usd: usd(day.estimated_usd),
                  tokens: count(day.total_tokens),
                  calls: count(day.calls),
                }),
              }))}
            />
          </SettingsGroup>

          <SettingsGroup title={t("admin.costs.by_provider")} index={3}>
            <AdminLines
              empty={t("admin.costs.by_provider.empty")}
              rows={summary.by_provider.map((provider) => ({
                key: provider.provider,
                left: provider.provider,
                right: t("admin.costs.provider_line", {
                  usd: usd(provider.estimated_usd),
                  tokens: count(provider.total_tokens),
                }),
              }))}
            />
          </SettingsGroup>

          <SettingsGroup title={t("admin.costs.by_operation")} index={4}>
            <AdminLines
              rows={summary.by_operation.map((operation) => ({
                key: operation.operation,
                left: operation.operation,
                right: t("admin.costs.operation_line", {
                  usd: usd(operation.estimated_usd),
                  calls: count(operation.calls),
                }),
              }))}
            />
          </SettingsGroup>

          <SettingsGroup title={t("admin.costs.top_users")} index={5}>
            <AdminLines
              rows={data.byUser.map((user) => ({
                key: user.user_id,
                left: `${user.display_name} (${user.tier})`,
                right: t("admin.costs.user_line", {
                  usd: usd(user.estimated_usd),
                  tokens: count(user.total_tokens),
                }),
              }))}
            />
          </SettingsGroup>

          {data.cacheStats.calls_with_cache > 0 || (data.cacheByOperation ?? []).length > 0 ? (
            <SettingsGroup
              title={t("admin.costs.cache.title")}
              index={6}
              tone="maya"
              note={t("admin.costs.cache.body", {
                days,
                percent: data.cacheStats.cache_ratio_percent,
                hit: count(data.cacheStats.cache_hit_tokens),
                prompt: count(data.cacheStats.prompt_tokens),
                calls: count(data.cacheStats.calls_with_cache),
              })}
            >
              {/* Claude only, misses included: read % · calls that hit / calls · tokens written */}
              <AdminLines
                rows={(data.cacheByOperation ?? []).map((operation) => ({
                  key: operation.operation,
                  left: operation.operation,
                  right: `${operation.hit_percent}% · ${count(operation.calls_with_hit)}/${count(operation.calls)} · +${count(operation.cache_write_tokens)}`,
                }))}
              />
            </SettingsGroup>
          ) : null}

          <SettingsGroup title={t("admin.costs.quota_events")} index={7}>
            <AdminLines
              rows={data.quotaEvents.map((event) => ({
                key: event.id,
                left: `${event.display_name} · ${event.resource} · ${event.event_type}`,
                right: formatDateTime(event.created_at, lang),
              }))}
            />
          </SettingsGroup>
        </>
      )}
    </SettingsPage>
  );
}
