"use client";

import { CalendarDays, ChevronRight, RefreshCw, Target } from "lucide-react";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { BodyCard, NutritionCard } from "@/components/analytics/board/BodyCards";
import { StepsCard } from "@/components/analytics/board/StepsCard";
import { GoalInsight, RangeHero, RangeStats } from "@/components/analytics/board/RangeHero";
import { WeekLedger } from "@/components/analytics/board/WeekSummary";
import { Segmented } from "@/components/app-ui/Segmented";
import {
  buildRangeView,
  previousDays,
  rangeDays,
  RANGE_SPAN,
  type AnalyticsRange,
} from "@/lib/analytics/range-view";
import { CalorieHistorySheet } from "@/components/analytics/CalorieHistorySheet";
import { PendingAnalyticsTray } from "@/components/analytics/PendingAnalyticsTray";
import { GoalsEditor } from "@/components/goals/GoalsEditor";
import { readAnalyticsCache, writeAnalyticsCache, ANALYTICS_UPDATED_EVENT } from "@/lib/analytics-client-cache";
import { useLang } from "@/lib/lang-context";
import { useSession } from "@/lib/session-context";
import { InlineAlert } from "@/components/InlineAlert";
import { errorToMessage } from "@/lib/i18n/api-error";
import { formatTime } from "@/lib/i18n/format";
import { apiGet } from "@/lib/api/client";
import type { AnalyticsBundleDTO } from "@/lib/services/analytics.service";
import { useOfflineRetry } from "@/hooks/useOfflineRetry";
import { syncNativeHealthSteps } from "@/lib/native/health-steps";
import { usePageSound } from "@/lib/sound/use-page-sound";

export default function AnalyticsPage() {
  const { t, lang } = useLang();
  // First visit since launch: the full arrival sound, then a chime as each card lands.
  usePageSound("analytics", { cardChimes: ".an-reveal" });
  const { isAuthenticated, home, refreshHome } = useSession();
  // The cache lives in the browser, so it is read after mount: reading it
  // during the first render made the server and client HTML differ.
  const [data, setData] = useState<AnalyticsBundleDTO | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [goalsOpen, setGoalsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [range, setRange] = useState<AnalyticsRange>("day");

  useEffect(() => {
    setData((current) => current ?? readAnalyticsCache());
  }, []);

  const loadAnalytics = useCallback(() => {
    if (!isAuthenticated) return;
    setLoadError(null);
    setRefreshing(true);
    void apiGet<AnalyticsBundleDTO>("/api/analytics")
      .then((bundle) => {
        setData(bundle);
        writeAnalyticsCache(bundle);
        setLastUpdated(new Date());
      })
      .catch((err) => {
        setLoadError(errorToMessage(err, t) || t("analytics.error.load"));
      })
      .finally(() => setRefreshing(false));
  }, [isAuthenticated, t]);

  useOfflineRetry(loadAnalytics);

  useEffect(() => {
    loadAnalytics();
    void syncNativeHealthSteps().catch(() => undefined);
  }, [loadAnalytics]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") loadAnalytics();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener(ANALYTICS_UPDATED_EVENT, loadAnalytics);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener(ANALYTICS_UPDATED_EVENT, loadAnalytics);
    };
  }, [loadAnalytics]);

  const today = data?.today ?? null;
  const history = data?.calorieHistory ?? [];
  const openHistory = today ? () => setHistoryOpen(true) : undefined;
  const { view, previous } = useMemo(() => {
    const todayKey = today?.entryDate ?? data?.calorieHistory?.at(-1)?.date ?? "";
    const week = data?.calorieHistory ?? [];
    const goal = today?.calorieGoal ?? 2100;
    const before = previousDays(range, week, data?.monthHistory, todayKey);
    return {
      view: buildRangeView(rangeDays(range, week, data?.monthHistory, todayKey), goal, RANGE_SPAN[range]),
      previous: before.length ? buildRangeView(before, goal) : null,
    };
  }, [range, data?.calorieHistory, data?.monthHistory, today]);

  return (
    <div className="phone-shell analytics-gradient relative flex flex-col">
      <main className="an-board flex-1 overflow-y-auto">
        <header className="an-top">
          <div className="min-w-0">
            <h1 className="an-top__title">{t("analytics.page_title")}</h1>
            <button
              type="button"
              className="an-top__sub"
              onClick={() => loadAnalytics()}
              disabled={refreshing || !isAuthenticated}
              aria-label={t("analytics.refresh")}
            >
              <span aria-live="polite">
                {lastUpdated && !loadError ? t("analytics.updated", { time: formatTime(lastUpdated, lang) }) : "\u00a0"}
              </span>
              <RefreshCw className={`h-3.5 w-3.5 shrink-0 ${refreshing ? "an-spin" : ""}`} aria-hidden />
            </button>
          </div>
          {openHistory ? (
            <button
              type="button"
              className="an-top__action"
              onClick={openHistory}
              aria-label={t("analytics.history.title")}
            >
              <CalendarDays className="h-5 w-5" aria-hidden />
            </button>
          ) : null}
        </header>

        {loadError && (
          <InlineAlert
            className="mb-1"
            message={loadError}
            onRetry={loadAnalytics}
            retryLabel={t("common.retry")}
            dismissLabel={t("common.dismiss")}
            onDismiss={() => setLoadError(null)}
          />
        )}

        <PendingAnalyticsTray />

        <Segmented
          className="an-range ink-enter"
          label={t("analytics.weekly")}
          value={range}
          onChange={setRange}
          options={[
            { value: "day", label: t("analytics.range.day") },
            { value: "week", label: t("analytics.range.week") },
            { value: "month", label: t("analytics.range.month") },
          ]}
        />

        {/* Keyed by range: switching Day, Week or Month plays the board in
            again as on opening, and the cards below wait for a scroll. */}
        <Fragment key={range}>
          <RangeHero range={range} view={view} previous={previous} today={today} />

          <NutritionCard data={data} range={range} view={view} />

          <RangeStats range={range} view={view} previous={previous} today={today} />

          {range !== "month" ? <GoalInsight score={data?.weeklyScore} /> : null}

          <BodyCard data={data} />

          <StepsCard data={data} range={range} view={view} previous={previous} />

          {range === "week" ? (
            <WeekLedger
              days={history}
              calorieGoal={today?.calorieGoal ?? 2100}
              maintenanceCalories={today?.maintenanceCalories}
            />
          ) : null}
        </Fragment>

        {isAuthenticated &&
          (goalsOpen ? (
            <div className="ink-panel ink-panel--pad">
              <GoalsEditor
                initial={{
                  primaryGoal: home?.goals.primaryGoal ?? null,
                  calorieGoal: today?.calorieGoal ?? home?.goals.calorieGoal ?? 2100,
                  workoutsTarget: today?.workoutsTarget ?? home?.goals.workoutsTarget ?? 5,
                  waterGoalLiters: today?.waterGoalLiters ?? home?.goals.waterGoalLiters ?? 2.5,
                  maintenanceCalories: today?.maintenanceCalories ?? null,
                }}
                onCancel={() => setGoalsOpen(false)}
                onSaved={async () => {
                  setGoalsOpen(false);
                  loadAnalytics();
                  await refreshHome();
                }}
              />
            </div>
          ) : (
            <button type="button" onClick={() => setGoalsOpen(true)} className="ink-panel an-goals ink-press">
              <Target className="h-4 w-4" aria-hidden />
              <span>{t("goals.title")}</span>
              <ChevronRight className="an-goals__chevron h-4 w-4 rtl:rotate-180" aria-hidden />
            </button>
          ))}
      </main>
      {historyOpen ? (
        <CalorieHistorySheet days={history} onClose={() => setHistoryOpen(false)} />
      ) : null}
    </div>
  );
}
