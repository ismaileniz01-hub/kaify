"use client";

import type { CSSProperties, ReactNode } from "react";
import { Figure } from "@/components/app-ui/Figure";
import { formatNumber } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import { buildWeekSlots } from "@/lib/analytics/week-slots";
import type { AnalyticsBundleDTO } from "@/lib/services/analytics.service";
import { stripTrendArrow } from "./trend";

const LB_PER_KG = 2.205;

function Tile({ coach, label, children, index }: { coach: string; label: string; children: ReactNode; index: number }) {
  return (
    <div className="ink-card an-tile ink-enter" style={{ "--i": index } as CSSProperties}>
      <p className="ink-label an-tag">
        <span className="ink-dot" data-coach={coach} />
        {label}
      </p>
      {children}
    </div>
  );
}

/** Weight, the week's workouts, water and steps: one quiet tile each. */
export function BodyTiles({ data, weekWorkouts }: { data: AnalyticsBundleDTO | null; weekWorkouts: number }) {
  const { t, lang, unit } = useLang();
  const today = data?.today ?? null;
  const imperial = unit === "imperial";
  const toUnit = (kg: number) => (imperial ? kg * LB_PER_KG : kg);
  const one = (n: number) => formatNumber(n, lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const whole = (n: number) => formatNumber(Math.round(n), lang);

  const trendKg = data?.weightTrendKg ?? null;
  const slots = buildWeekSlots(data?.calorieHistory);
  const waterGoal = today?.waterGoalLiters ?? 0;
  const water = today?.waterLiters ?? 0;
  const waterPct = waterGoal > 0 ? Math.min(100, Math.round((water / waterGoal) * 100)) : 0;
  const weekSteps = (data?.weeklySteps ?? []).slice(-7);
  const avgSteps = weekSteps.length
    ? Math.round(weekSteps.reduce((sum, d) => sum + Math.max(0, d.steps), 0) / weekSteps.length)
    : null;

  return (
    <div className="an-tiles">
      <Tile coach="leo" label={t("analytics.weight")} index={0}>
        <Figure value={today?.weightKg != null ? toUnit(today.weightKg) : null} format={one} size="lg" unit={imperial ? "lb" : "kg"} />
        <p className="ink-meta an-tile__foot">
          {trendKg == null ? (
            t("analytics.no_trend")
          ) : trendKg === 0 ? (
            t("analytics.weight_stable")
          ) : (
            <span className="ink-delta" data-tone="flat">
              {trendKg > 0 ? "+" : "−"}
              {one(Math.abs(toUnit(trendKg)))} {imperial ? "lb" : "kg"}
            </span>
          )}
        </p>
      </Tile>

      <Tile coach="alex" label={t("analytics.workouts_week")} index={1}>
        <p className="an-tile__pair">
          <Figure value={today ? weekWorkouts : null} format={whole} size="lg" />
          {today ? <span className="an-tile__of">/ {whole(today.workoutsTarget)}</span> : null}
        </p>
        <ol className="an-week-ticks" aria-hidden>
          {slots.map((slot) => (
            <li key={slot.date} data-on={slot.workouts > 0 || undefined} data-future={!slot.past || undefined} />
          ))}
        </ol>
      </Tile>

      <Tile coach="maya" label={t("analytics.hydration")} index={2}>
        <Figure value={today ? water : null} format={one} size="lg" unit="L" />
        <div
          className="ink-meter an-tile__meter"
          role="progressbar"
          aria-label={t("analytics.hydration")}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={waterPct}
          style={{ "--fill": waterPct / 100, "--meter": "var(--coach-maya)" } as CSSProperties}
        >
          <span />
        </div>
        <p className="ink-meta an-tile__foot">
          {today ? stripTrendArrow(t("analytics.hydration.trend", { percent: waterPct })) : t("analytics.no_trend")}
        </p>
      </Tile>

      <Tile coach="alex" label={t("analytics.steps")} index={3}>
        <Figure value={today ? today.steps : null} format={whole} size="lg" />
        <p className="ink-meta an-tile__foot">
          {avgSteps == null ? t("analytics.no_trend") : `${t("analytics.avg_steps")} ${whole(avgSteps)}`}
        </p>
      </Tile>
    </div>
  );
}
