"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronRight, Droplet, Dumbbell, Flame, Target } from "lucide-react";
import { useTweenedNumber } from "@/components/app-ui/Figure";
import { Ring } from "@/components/app-ui/Ring";
import { formatNumber } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import {
  intakeChangeIsGood,
  percentChange,
  type AnalyticsRange,
  type RangeView,
} from "@/lib/analytics/range-view";
import type { AnalyticsDailyDTO, WeeklyFitnessScoreDTO } from "@/lib/services/analytics.service";
import { AreaChart } from "./AreaChart";
import { stripTrendArrow } from "./trend";
import { useSeen } from "./use-seen";

const COMPARE_KEY: Record<AnalyticsRange, string> = {
  day: "analytics.vs_day",
  week: "analytics.vs_week",
  month: "analytics.vs_month",
};

export type Tone = "good" | "bad" | "flat";

/** A green or red arrow with the change beside it; no arrow when flat. */
export function Trend({ change, tone, children }: { change: number; tone: Tone; children: ReactNode }) {
  const Icon = change > 0 ? ArrowUp : change < 0 ? ArrowDown : null;
  return (
    <span className="an-trend" data-tone={tone}>
      {Icon ? <Icon className="an-trend__arrow" aria-hidden strokeWidth={2.4} /> : null}
      {children}
    </span>
  );
}

/** Where the sparkles over the hills sit (percent of the hero) and when they twinkle. */
const SPARKLES = [
  { x: 62, y: 14, d: 0 },
  { x: 78, y: 30, d: 1.1 },
  { x: 90, y: 10, d: 2.3 },
  { x: 70, y: 44, d: 0.6 },
  { x: 86, y: 52, d: 1.8 },
  { x: 55, y: 34, d: 2.9 },
];

/** Slow glows and a few twinkling sparkles behind the figure. */
function Aurora() {
  return (
    <span className="an-aurora" aria-hidden>
      <i className="an-aurora__glow" data-glow="a" />
      <i className="an-aurora__glow" data-glow="b" />
      {SPARKLES.map((s) => (
        <i
          key={`${s.x}-${s.y}`}
          className="an-aurora__spark"
          style={{ "--x": `${s.x}%`, "--y": `${s.y}%`, "--d": `${s.d}s` } as CSSProperties}
        />
      ))}
    </span>
  );
}

/** Soft violet hills behind the figure. */
function Hills() {
  return (
    <svg className="an-hills" viewBox="0 0 320 220" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id="an-hill-a" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#9d82f5" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#8b6cf0" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="an-hill-b" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#7a58e0" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#6d4bd8" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path className="an-hills__back" d="M0 220 C 70 170 120 70 190 60 S 270 10 320 0 L 320 220 Z" fill="url(#an-hill-a)" />
      <path className="an-hills__front" d="M30 220 C 90 180 140 120 200 118 S 280 80 320 70 L 320 220 Z" fill="url(#an-hill-b)" />
    </svg>
  );
}

/**
 * The calories at the top of the board: what was eaten over the range against
 * the range's whole budget (seven days' worth for a week, thirty for a month)
 * with what is left, the change from the period before, and the intake curve
 * (today's ring on the day view).
 */
export function RangeHero({
  range,
  view,
  previous,
  today,
}: {
  range: AnalyticsRange;
  view: RangeView;
  previous: RangeView | null;
  today: AnalyticsDailyDTO | null;
}) {
  const { t, lang } = useLang();
  const fmt = (n: number) => formatNumber(Math.round(n), lang);
  const [picked, setPicked] = useState<{ range: AnalyticsRange; index: number } | null>(null);
  const isDay = range === "day";
  const last = Math.max(0, view.points.length - 1);
  const index = picked && picked.range === range ? Math.min(picked.index, last) : last;

  const consumed = isDay ? (today?.caloriesConsumed ?? view.points[0]?.consumed ?? null) : view.consumed;
  const goal = isDay ? (today?.calorieGoal ?? view.goal) : view.budget;
  const left = consumed != null && goal > 0 ? goal - consumed : null;
  // The figures count up on arrival and glide when the range changes.
  const consumedShown = useTweenedNumber(consumed);
  const goalShown = useTweenedNumber(goal > 0 ? goal : null);
  const leftShown = useTweenedNumber(left);

  // Like for like: the period before covers as many days as this one.
  const comparable = previous && previous.loggedDays > 0 && view.loggedDays > 0 ? previous : null;
  const change = comparable ? percentChange(view.consumed, comparable.consumed) : null;
  const compare = (() => {
    if (change == null || !comparable) return null;
    const tone: Tone =
      change === 0
        ? "flat"
        : intakeChangeIsGood(view.consumed, comparable.consumed, view.elapsedBudget)
          ? "good"
          : "bad";
    const text = stripTrendArrow(t(COMPARE_KEY[range], { percent: "§" }));
    const match = text.match(/%\s?§|§\s?%/);
    if (!match || match.index == null) return null;
    return {
      tone,
      before: text.slice(0, match.index),
      figure: match[0].replace("§", fmt(Math.abs(change))),
      after: text.slice(match.index + match[0].length),
    };
  })();

  return (
    <section className="an-hero ink-enter" aria-label={t("analytics.calories")}>
      <Aurora />
      <Hills />

      <div className="an-hero__figure">
        <span className="an-hero__num">{consumedShown == null ? "—" : fmt(consumedShown)}</span>
        {goalShown != null ? <span className="an-hero__of">/ {fmt(goalShown)}</span> : null}
      </div>
      <p className="an-hero__unit">
        kcal
        {left != null ? (
          <span className="an-hero__left" data-tone={left >= 0 ? "good" : "bad"}>
            {left >= 0
              ? t("analytics.weekly_energy.remaining", { value: fmt(Math.abs(leftShown ?? left)) })
              : t("analytics.weekly_energy.over", { value: fmt(Math.abs(leftShown ?? left)) })}
          </span>
        ) : null}
      </p>
      {!isDay && view.average != null ? (
        <p className="an-hero__net">
          {t("analytics.avg_steps")} <span className="an-num">{fmt(view.average)}</span> kcal
        </p>
      ) : null}
      <p className="an-hero__compare">
        {compare ? (
          <>
            {compare.before ? <span>{compare.before}</span> : null}
            <Trend change={change ?? 0} tone={compare.tone}>
              {compare.figure}
            </Trend>
            {compare.after ? <span>{compare.after}</span> : null}
          </>
        ) : (
          " "
        )}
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
                  colors: left != null && left < 0 ? ["#ff6b6b", "#ff9a8b"] : ["#6d4bd8", "#b9a3ff"],
                },
              ]}
            >
              <span className="an-hero__pct">{goal > 0 && consumed != null ? Math.round((consumed / goal) * 100) : 0}%</span>
            </Ring>
          </div>
          <dl className="an-hero__io">
            <div>
              <dt className="ink-meta">{t("analytics.history.eaten")}</dt>
              <dd className="ink-figure ink-figure--md">{consumed == null ? "—" : fmt(consumed)}</dd>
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
        <AreaChart
          key={range}
          points={view.points}
          active={index}
          onPick={(next) => setPicked({ range, index: next })}
          label={t("analytics.calories")}
        />
      )}
    </section>
  );
}

/** Workout burn, workouts and water, each against the period before. */
export function RangeStats({
  range,
  view,
  previous,
  today,
}: {
  range: AnalyticsRange;
  view: RangeView;
  previous: RangeView | null;
  today: AnalyticsDailyDTO | null;
}) {
  const { t, lang } = useLang();
  const fmt = (n: number) => formatNumber(Math.round(n), lang);
  const litres = (n: number) => formatNumber(n, lang, { maximumFractionDigits: 1 });
  const isDay = range === "day";
  const target = today?.workoutsTarget ?? 0;
  const burned = isDay && today ? today.caloriesBurned : view.burned;
  const workouts = isDay && today ? today.workoutsCompleted : view.workouts;
  const water = isDay && today ? Math.max(today.waterLiters, view.water) : view.water;
  const waterGoal = isDay && today ? today.waterGoalLiters : view.waterGoal;
  const before = previous && previous.days > 0 ? previous : null;

  // The row counts up when it scrolls in, not while it is still below the fold.
  const { ref, seen } = useSeen<HTMLElement>();
  const burnedShown = useTweenedNumber(seen ? burned : null) ?? 0;
  const waterShown = useTweenedNumber(seen ? water : null) ?? 0;
  const burnChange = before ? percentChange(burned, before.burned) : null;
  const waterChange = before ? percentChange(water, before.water) : null;
  const stats = [
    {
      key: "burn",
      icon: <Flame className="h-5 w-5" aria-hidden strokeWidth={1.8} />,
      label: t("analytics.history.workout_burn"),
      value:
        burnedShown >= 10000
          ? `${formatNumber(burnedShown / 1000, lang, { maximumFractionDigits: 1 })}k`
          : fmt(burnedShown),
      unit: "kcal",
      change: burnChange,
      shown: burnChange == null ? null : `${fmt(Math.abs(burnChange))}%`,
    },
    {
      key: "workouts",
      icon: <Dumbbell className="h-5 w-5" aria-hidden strokeWidth={1.8} />,
      label: t("analytics.workouts"),
      value: range === "week" && target > 0 ? `${fmt(workouts)} / ${fmt(target)}` : fmt(workouts),
      unit: "",
      change: before ? workouts - before.workouts : null,
      shown: before ? fmt(Math.abs(workouts - before.workouts)) : null,
    },
    {
      key: "water",
      icon: <Droplet className="h-5 w-5" aria-hidden strokeWidth={1.8} />,
      label: t("analytics.water"),
      // A week or month of water is too wide to fit beside its target.
      value: isDay && waterGoal > 0 ? `${litres(waterShown)} / ${litres(waterGoal)}` : litres(waterShown),
      unit: "L",
      change: waterChange,
      shown: waterChange == null ? null : `${fmt(Math.abs(waterChange))}%`,
    },
  ];

  return (
    <section
      ref={ref}
      className="an-stats an-reveal ink-enter"
      data-seen={seen ? "" : undefined}
      style={{ "--i": 3 } as CSSProperties}
      aria-label={t("analytics.weekly")}
    >
      {stats.map((s) => (
        <div key={s.key} className="an-stats__item" data-stat={s.key}>
          <span className="an-stats__icon">{s.icon}</span>
          <span className="an-stats__label">{s.label}</span>
          <span className="an-stats__value">
            {s.value}
            {s.unit ? <span className="an-stats__unit">{s.unit}</span> : null}
          </span>
          <span className="an-stats__change">
            {s.change != null && s.shown != null ? (
              <Trend change={s.change} tone={s.change === 0 ? "flat" : s.change > 0 ? "good" : "bad"}>
                {s.shown}
              </Trend>
            ) : (
              " "
            )}
          </span>
        </div>
      ))}
    </section>
  );
}

/** How far into the week's targets the user is, as one short card. */
export function GoalInsight({ score, onOpen }: { score: WeeklyFitnessScoreDTO | null | undefined; onOpen?: () => void }) {
  const { t, lang } = useLang();
  const { ref, seen } = useSeen<HTMLElement>();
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
      {onOpen ? <ChevronRight className="h-4 w-4 shrink-0 rtl:rotate-180 text-[var(--fg-3)]" aria-hidden /> : null}
    </>
  );
  return onOpen ? (
    <button
      ref={ref}
      type="button"
      className="ink-panel an-insight an-reveal ink-press ink-enter"
      data-seen={seen ? "" : undefined}
      style={{ "--i": 4 } as CSSProperties}
      onClick={onOpen}
    >
      {body}
    </button>
  ) : (
    <section
      ref={ref}
      className="ink-panel an-insight an-reveal ink-enter"
      data-seen={seen ? "" : undefined}
      style={{ "--i": 4 } as CSSProperties}
    >
      {body}
    </section>
  );
}
