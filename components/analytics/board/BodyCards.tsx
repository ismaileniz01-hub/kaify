"use client";

import type { CSSProperties, ReactNode } from "react";
import { Activity, Footprints, Utensils } from "lucide-react";
import { Figure } from "@/components/app-ui/Figure";
import { Ring } from "@/components/app-ui/Ring";
import { formatDate, formatNumber } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import type { AnalyticsRange } from "@/lib/analytics/range-view";
import type { AnalyticsBundleDTO } from "@/lib/services/analytics.service";
import { stripTrendArrow } from "./trend";

const LB_PER_KG = 2.205;

function ratio(value: number, goal: number): number {
  return goal > 0 ? Math.min(1, Math.max(0, value / goal)) : 0;
}

function CardHead({ icon, title }: { icon: ReactNode; title: string }) {
  return (
    <header className="an-card-head">
      <span className="an-card-head__icon">{icon}</span>
      <h2 className="an-card-head__title">{title}</h2>
    </header>
  );
}

/** Weight, water and steps as three rings with the change under each. */
export function BodyRings({ data }: { data: AnalyticsBundleDTO | null }) {
  const { t, lang, unit } = useLang();
  const today = data?.today ?? null;
  const imperial = unit === "imperial";
  const one = (n: number) => formatNumber(n, lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const whole = (n: number) => formatNumber(Math.round(n), lang);
  const weight = today?.weightKg != null ? Number(today.weightKg) * (imperial ? LB_PER_KG : 1) : null;
  const trend = data?.weightTrendKg ?? null;
  const week = (data?.weeklySteps ?? []).slice(-7);
  const avgSteps = week.length ? week.reduce((sum, d) => sum + d.steps, 0) / week.length : 0;
  const steps = today?.steps ?? 0;
  const water = today?.waterLiters ?? 0;
  const waterGoal = today?.waterGoalLiters ?? 0;

  const rings = [
    {
      key: "weight",
      label: t("analytics.weight"),
      value: null as number | null,
      colors: ["#6d32e0", "#b79bff"] as [string, string],
      figure: weight == null ? "—" : one(weight),
      unit: imperial ? "lb" : "kg",
      note:
        trend == null
          ? t("analytics.no_trend")
          : trend === 0
            ? t("analytics.weight_stable")
            : `${trend < 0 ? "↓" : "↑"} ${one(Math.abs(trend) * (imperial ? LB_PER_KG : 1))}`,
      tone: trend == null || trend === 0 ? "muted" : trend < 0 ? "good" : "warn",
    },
    {
      key: "water",
      label: t("analytics.hydration"),
      value: ratio(water, waterGoal),
      colors: ["#2b8fff", "#8fd0ff"] as [string, string],
      figure: one(water),
      unit: "L",
      note: stripTrendArrow(t("analytics.hydration.trend", { percent: Math.round(ratio(water, waterGoal) * 100) })),
      tone: "muted",
    },
    {
      key: "steps",
      label: t("analytics.steps"),
      value: avgSteps > 0 ? ratio(steps, avgSteps) : null,
      colors: ["#ff8a3d", "#ffc861"] as [string, string],
      figure: whole(steps),
      unit: "",
      note: `${t("analytics.avg_steps")} ${whole(avgSteps)}`,
      tone: "muted",
    },
  ];

  return (
    <section className="ink-panel an-body ink-enter" style={{ "--i": 5 } as CSSProperties}>
      <CardHead icon={<Activity className="h-4 w-4" aria-hidden />} title={t("analytics.weekly_score.body")} />
      <ul className="an-body__rings">
        {rings.map((r, i) => (
          <li key={r.key} data-ring={r.key}>
            <Ring size={92} stroke={7} delayMs={420 + i * 120} tracks={[{ value: r.value, colors: r.colors }]}>
              <span className="an-body__figure">
                {r.figure}
                {r.unit ? <small>{r.unit}</small> : null}
              </span>
              <span className="an-body__label">{r.label}</span>
            </Ring>
            <span className="an-body__note" data-tone={r.tone}>
              {r.note}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Today's intake against the target, and the three macros. */
export function NutritionCard({ data }: { data: AnalyticsBundleDTO | null }) {
  const { t, lang } = useLang();
  const today = data?.today ?? null;
  const fmt = (n: number) => formatNumber(Math.round(n), lang);
  if (!today) return null;
  const goal = today.calorieGoal;
  const over = goal > 0 && today.caloriesConsumed > goal;
  const macros = [
    { key: "protein", label: t("analytics.protein"), value: today.proteinG, goal: today.proteinGoalG, color: "#ff6b8a" },
    { key: "carbs", label: t("analytics.carbs"), value: today.carbsG, goal: today.carbsGoalG, color: "#ffc861" },
    { key: "fat", label: t("analytics.fat"), value: today.fatG, goal: today.fatGoalG, color: "#5aa9ff" },
  ];
  const kcal = macros.map((m, i) => m.value * (i === 2 ? 9 : 4));
  const total = kcal.reduce((a, b) => a + b, 0);
  let acc = 0;
  const stops = macros
    .map((m, i) => {
      const from = total ? (acc / total) * 100 : 0;
      acc += kcal[i];
      const to = total ? (acc / total) * 100 : 0;
      return `${m.color} ${from}% ${to}%`;
    })
    .join(", ");

  return (
    <section className="ink-panel an-food ink-enter" style={{ "--i": 3 } as CSSProperties}>
      <CardHead icon={<Utensils className="h-4 w-4" aria-hidden />} title={t("analytics.weekly_score.food")} />
      <div className="an-food__top">
        <div className="min-w-0 flex-1">
          <p className="an-food__figure">
            <Figure value={today.caloriesConsumed} format={fmt} size="lg" />
            <span className="ink-meta">/ {fmt(goal)} kcal</span>
          </p>
          <span className="an-food__bar" data-over={over || undefined} aria-hidden>
            <span style={{ "--fill": ratio(today.caloriesConsumed, goal) } as CSSProperties} />
          </span>
        </div>
        <span
          className="an-food__donut"
          style={{ "--donut": total ? `conic-gradient(${stops})` : "var(--ink-3)" } as CSSProperties}
          aria-hidden
        />
      </div>
      <ul className="an-food__macros">
        {macros.map((m) => (
          <li key={m.key} style={{ "--macro": m.color } as CSSProperties}>
            <span className="an-food__macro-label">{m.label}</span>
            <span className="an-food__macro-value">
              <span className="ink-figure ink-figure--sm">{fmt(m.value)}</span>
              <span className="ink-meta"> / {fmt(m.goal)} g</span>
            </span>
            <span className="an-food__macro-bar" aria-hidden>
              <span style={{ "--fill": ratio(m.value, m.goal) } as CSSProperties} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Steps per day over the range, today's bar lit. */
export function StepsBars({ data, range }: { data: AnalyticsBundleDTO | null; range: AnalyticsRange }) {
  const { t, lang } = useLang();
  const all = data?.weeklySteps ?? [];
  const days = all.slice(range === "month" ? -30 : -7);
  if (days.length === 0) {
    return (
      <section className="ink-panel an-steps ink-enter" style={{ "--i": 6 } as CSSProperties}>
        <CardHead icon={<Footprints className="h-4 w-4" aria-hidden />} title={t("analytics.steps")} />
        <p className="ink-meta mt-2">{t("analytics.steps_empty")}</p>
      </section>
    );
  }
  const max = Math.max(...days.map((d) => d.steps), 1);
  const avg = days.reduce((sum, d) => sum + d.steps, 0) / days.length;
  const shown = range === "day" ? (data?.today.steps ?? days.at(-1)!.steps) : avg;

  return (
    <section className="ink-panel an-steps ink-enter" style={{ "--i": 6 } as CSSProperties}>
      <CardHead icon={<Footprints className="h-4 w-4" aria-hidden />} title={t("analytics.steps")} />
      <div className="an-steps__body">
        <div className="an-steps__figure">
          {range !== "day" ? <span className="ink-meta">{t("analytics.avg_steps")}</span> : null}
          <Figure value={shown} format={(n) => formatNumber(Math.round(n), lang)} size="lg" />
        </div>
        <ol className="an-steps__bars" data-month={range === "month" || undefined}>
          {days.map((d, i) => (
            <li
              key={d.date}
              data-today={i === days.length - 1 || undefined}
              style={{ "--h": d.steps / max, "--i": i } as CSSProperties}
              title={`${formatDate(`${d.date}T12:00:00`, lang, { day: "numeric", month: "short" })}: ${formatNumber(d.steps, lang)}`}
            >
              <span />
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
