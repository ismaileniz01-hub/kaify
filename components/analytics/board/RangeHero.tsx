"use client";

import type { CSSProperties } from "react";
import { ChevronRight, Dumbbell, Flame, NotebookPen, Target } from "lucide-react";
import { Figure } from "@/components/app-ui/Figure";
import { Ring } from "@/components/app-ui/Ring";
import { formatNumber } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import type { AnalyticsRange, RangeView } from "@/lib/analytics/range-view";
import type { AnalyticsDailyDTO, WeeklyFitnessScoreDTO } from "@/lib/services/analytics.service";
import { AreaChart } from "./AreaChart";

/** The range's calories: today's ring, or the intake curve for week and month. */
export function RangeHero({
  range,
  view,
  today,
  onOpenHistory,
}: {
  range: AnalyticsRange;
  view: RangeView;
  today: AnalyticsDailyDTO | null;
  onOpenHistory?: () => void;
}) {
  const { t, lang } = useLang();
  const fmt = (n: number) => formatNumber(Math.round(n), lang);
  const isDay = range === "day";
  const consumed = isDay ? (today?.caloriesConsumed ?? null) : view.average;
  const goal = isDay ? (today?.calorieGoal ?? view.goal) : view.goal;
  const left = consumed != null && goal > 0 ? goal - consumed : null;

  return (
    <section className="ink-panel an-hero ink-enter" aria-label={t("analytics.calories")}>
      <header className="an-hero__head">
        <p className="ink-kicker an-tag">
          <span className="ink-dot" data-coach="maya" />
          {t("analytics.calories")}
        </p>
        {onOpenHistory ? (
          <button type="button" className="an-link" onClick={onOpenHistory}>
            {t("analytics.history.title")}
            <ChevronRight className="h-3.5 w-3.5" aria-hidden />
          </button>
        ) : null}
      </header>

      <div className="an-hero__figure">
        {!isDay ? <span className="an-hero__avg">{t("analytics.avg_steps")}</span> : null}
        <Figure value={consumed} format={fmt} size="xl" />
        <span className="an-hero__unit">kcal</span>
      </div>

      <p className="an-hero__delta">
        {isDay && left != null ? (
          <span className="an-delta" data-tone={left >= 0 ? "good" : "warn"}>
            {left >= 0
              ? t("analytics.weekly_energy.remaining", { value: fmt(left) })
              : t("analytics.weekly_energy.over", { value: fmt(-left) })}
          </span>
        ) : !isDay ? (
          <span className="an-delta" data-tone="muted">
            {t("analytics.weekly_energy.logged_days", { logged: view.loggedDays, elapsed: view.days })}
          </span>
        ) : null}
        <span className="ink-meta">
          {t("analytics.history.intake_target")} <span className="an-num">{goal ? fmt(goal) : "—"}</span>
        </span>
      </p>

      {isDay ? (
        <div className="an-hero__day">
          <div
            role="progressbar"
            aria-label={t("analytics.calories")}
            aria-valuemin={0}
            aria-valuemax={goal || 100}
            aria-valuenow={Math.round(consumed ?? 0)}
          >
            <Ring
              size={132}
              stroke={13}
              delayMs={240}
              tracks={[
                {
                  value: consumed == null || goal <= 0 ? null : Math.min(1, consumed / goal),
                  colors: left != null && left < 0 ? ["#ffb547", "#ff8a3d"] : ["#6d32e0", "#b79bff"],
                },
              ]}
            >
              <span className="an-hero__pct">{goal > 0 && consumed != null ? Math.round((consumed / goal) * 100) : 0}%</span>
            </Ring>
          </div>
          <dl className="an-hero__io">
            <div>
              <dt className="ink-meta">{t("analytics.history.eaten")}</dt>
              <dd className="ink-figure ink-figure--md">{today ? fmt(today.caloriesConsumed) : "—"}</dd>
            </div>
            <div>
              <dt className="ink-meta">{t("analytics.history.workout_burn")}</dt>
              <dd className="ink-figure ink-figure--md an-hero__burn">{today ? fmt(today.caloriesBurned) : "—"}</dd>
            </div>
            <div>
              <dt className="ink-meta">{t("analytics.history.maintenance")}</dt>
              <dd className="ink-figure ink-figure--md">
                {today?.maintenanceCalories != null ? fmt(today.maintenanceCalories) : "—"}
              </dd>
            </div>
          </dl>
        </div>
      ) : (
        <AreaChart key={range} points={view.points} label={t("analytics.calories")} />
      )}
    </section>
  );
}

/** Three figures for the range: workout burn, workouts and days logged. */
export function RangeStats({
  range,
  view,
  today,
  weekWorkouts,
}: {
  range: AnalyticsRange;
  view: RangeView;
  today: AnalyticsDailyDTO | null;
  weekWorkouts: number;
}) {
  const { t, lang } = useLang();
  const fmt = (n: number) => formatNumber(Math.round(n), lang);
  const workouts = range === "week" ? weekWorkouts : view.workouts;
  const target = today?.workoutsTarget ?? 0;
  const stats = [
    {
      key: "burn",
      icon: <Flame className="h-4 w-4" aria-hidden />,
      label: t("analytics.history.workout_burn"),
      value: fmt(range === "day" ? (today?.caloriesBurned ?? 0) : view.burned),
      unit: "kcal",
    },
    {
      key: "workouts",
      icon: <Dumbbell className="h-4 w-4" aria-hidden />,
      label: t("analytics.workouts"),
      value: range === "week" && target > 0 ? `${fmt(workouts)}/${fmt(target)}` : fmt(range === "day" ? (today?.workoutsCompleted ?? 0) : workouts),
      unit: "",
    },
    {
      key: "logged",
      icon: <NotebookPen className="h-4 w-4" aria-hidden />,
      label: t("analytics.weekly_score.food"),
      value: `${fmt(view.loggedDays)}/${fmt(view.days)}`,
      unit: t("streak.days"),
    },
  ];

  return (
    <section className="ink-panel an-stats ink-enter" style={{ "--i": 2 } as CSSProperties} aria-label={t("analytics.weekly")}>
      {stats.map((s) => (
        <div key={s.key} className="an-stats__item" data-stat={s.key}>
          <span className="an-stats__icon">{s.icon}</span>
          <span className="ink-meta an-stats__label">{s.label}</span>
          <span className="an-stats__value">
            <span className="ink-figure ink-figure--sm">{s.value}</span>
            {s.unit ? <span className="an-stats__unit">{s.unit}</span> : null}
          </span>
        </div>
      ))}
    </section>
  );
}

/** How far into the week's targets the user is, as one short card. */
export function GoalInsight({ score, onOpen }: { score: WeeklyFitnessScoreDTO | null | undefined; onOpen?: () => void }) {
  const { t, lang } = useLang();
  if (!score) return null;
  const pct = Math.min(100, Math.max(0, Math.round(score.weeklyGoalPercent)));
  const body = (
    <>
      <Ring size={52} stroke={6} delayMs={500} tracks={[{ value: pct / 100, colors: ["#6d32e0", "#b79bff"] }]}>
        <Target className="h-4 w-4 text-[var(--accent)]" aria-hidden />
      </Ring>
      <span className="an-insight__text">
        <span className="an-insight__title">
          {t("analytics.weekly_score.goal_progress")}
          <span className="an-insight__pct">{formatNumber(pct, lang)}%</span>
        </span>
        <span className="ink-meta">
          {t("analytics.weekly_score.food_days", { count: score.foodDaysLogged })} ·{" "}
          {t("analytics.weekly_score.body_scans", { count: score.bodyScansCount })}
        </span>
      </span>
      {onOpen ? <ChevronRight className="h-4 w-4 shrink-0 text-[var(--fg-3)]" aria-hidden /> : null}
    </>
  );
  return onOpen ? (
    <button type="button" className="ink-panel an-insight ink-press ink-enter" style={{ "--i": 3 } as CSSProperties} onClick={onOpen}>
      {body}
    </button>
  ) : (
    <section className="ink-panel an-insight ink-enter" style={{ "--i": 3 } as CSSProperties}>
      {body}
    </section>
  );
}
