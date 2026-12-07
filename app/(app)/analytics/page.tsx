"use client";

import { ChevronRight, RefreshCw, Target } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { BodyTiles } from "@/components/analytics/board/BodyTiles";
import { TodayPanel } from "@/components/analytics/board/TodayPanel";
import { WeekChart } from "@/components/analytics/board/WeekChart";
import { WeekLedger, WeekScore } from "@/components/analytics/board/WeekSummary";
import { CalorieHistorySheet } from "@/components/analytics/CalorieHistorySheet";
import { GoalsEditor } from "@/components/goals/GoalsEditor";
import { readAnalyticsCache, writeAnalyticsCache, ANALYTICS_UPDATED_EVENT } from "@/lib/analytics-client-cache";
import { useLang } from "@/lib/lang-context";
import { useSession } from "@/lib/session-context";
import { InlineAlert } from "@/components/InlineAlert";
import { errorToMessage } from "@/lib/i18n/api-error";
import { formatTime } from "@/lib/i18n/format";
import { apiGet } from "@/lib/api/client";
import type { AnalyticsBundleDTO } from "@/lib/services/analytics.service";
import { AppHeader } from "@/components/navigation/AppHeader";
import { useOfflineRetry } from "@/hooks/useOfflineRetry";
import { syncNativeHealthSteps } from "@/lib/native/health-steps";

export default function AnalyticsPage() {
  const { t, lang } = useLang();
  const { isAuthenticated, home, refreshHome } = useSession();
  // The cache lives in the browser, so it is read after mount: reading it
  // during the first render made the server and client HTML differ.
  const [data, setData] = useState<AnalyticsBundleDTO | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [goalsOpen, setGoalsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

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
  const weekWorkouts =
    data?.weekWorkoutsCompleted ??
    data?.calorieHistory?.reduce((sum, day) => sum + day.workoutsCompleted, 0) ??
    today?.workoutsCompleted ??
    0;
  const openHistory = today ? () => setHistoryOpen(true) : undefined;

  return (
    <div className="phone-shell analytics-gradient relative flex flex-col">
      <AppHeader
        title={t("analytics.page_title")}
        trailing={
          <button
            type="button"
            onClick={() => loadAnalytics()}
            disabled={refreshing || !isAuthenticated}
            className="app-header__action disabled:opacity-40"
            aria-label={t("analytics.refresh")}
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "an-spin" : ""}`} />
          </button>
        }
      />

      <main className="an-board flex-1 overflow-y-auto">
        <p className="ink-meta an-updated" aria-live="polite">
          {lastUpdated && !loadError ? t("analytics.updated", { time: formatTime(lastUpdated, lang) }) : "\u00a0"}
        </p>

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

        <TodayPanel today={today} onOpen={openHistory} />

        <WeekChart history={history} steps={data?.weeklySteps ?? []} onOpenHistory={openHistory} />

        <BodyTiles data={data} weekWorkouts={weekWorkouts} />

        <WeekLedger
          days={history}
          calorieGoal={today?.calorieGoal ?? 2100}
          maintenanceCalories={today?.maintenanceCalories}
        />

        <WeekScore score={data?.weeklyScore} />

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
