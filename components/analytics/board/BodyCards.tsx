"use client";

import { weightTrendTone } from "@/lib/analytics/weight-trend-tone";
import type { CSSProperties, ReactNode } from "react";
import { Activity, Utensils } from "lucide-react";
import { Figure } from "@/components/app-ui/Figure";
import { formatNumber } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import { RANGE_SPAN, type AnalyticsRange, type RangeView } from "@/lib/analytics/range-view";
import type { AnalyticsBundleDTO } from "@/lib/services/analytics.service";
import { useSeen } from "./use-seen";
import { LB_PER_KG } from "@/lib/units";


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

/**
 * Where the weight sits on a short scale: the last weigh-in as a ghost mark
 * and today's mark gliding over from it when the card scrolls in.
 */
function WeightScale({ now, before, unit }: { now: number; before: number | null; unit: string }) {
  const { lang } = useLang();
  const { ref, seen: visible } = useSeen<HTMLDivElement>(0.4);
  const low = Math.floor(Math.min(now, before ?? now) - 1.5);
  const high = Math.max(low + 4, Math.ceil(Math.max(now, before ?? now) + 1.5));
  const at = (v: number) => (v - low) / (high - low);
  const ticks = Array.from({ length: (high - low) * 2 + 1 }, (_, i) => low + i / 2);
  return (
    <div
      ref={ref}
      className="an-scale"
      data-seen={visible ? "" : undefined}
      style={{ "--from": at(before ?? now), "--to": at(now) } as CSSProperties}
      aria-hidden
    >
      <div className="an-scale__ticks">
        {ticks.map((v, i) => (
          <span key={v} className="an-scale__tick" data-major={Number.isInteger(v) || undefined} style={{ "--i": i } as CSSProperties} />
        ))}
      </div>
      {before != null ? <span className="an-scale__ghost" /> : null}
      <span className="an-scale__mover">
        <span className="an-scale__mark" />
      </span>
      <div className="an-scale__ends">
        <span>
          {formatNumber(low, lang)} {unit}
        </span>
        <span>
          {formatNumber(high, lang)} {unit}
        </span>
      </div>
    </div>
  );
}

/** The weight, its change since the last weigh-in and the week's body scans. */
export function BodyCard({ data }: { data: AnalyticsBundleDTO | null }) {
  const { t, lang, unit } = useLang();
  const { ref, seen: visible } = useSeen<HTMLElement>();
  const imperial = unit === "imperial";
  const factor = imperial ? LB_PER_KG : 1;
  const unitLabel = imperial ? "lb" : "kg";
  const one = (n: number) => formatNumber(n, lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const kg = data?.today.weightKg;
  const weight = kg != null ? Number(kg) * factor : null;
  const trend = data?.weightTrendKg ?? null;
  const change = trend == null ? null : trend * factor;
  const scans = data?.weeklyScore.bodyScansCount ?? 0;
  const tone = weightTrendTone(change, data?.primaryGoal);

  return (
    <section
      ref={ref}
      className="ink-panel an-body an-reveal ink-enter"
      data-seen={visible ? "" : undefined}
      style={{ "--i": 5 } as CSSProperties}
    >
      <CardHead icon={<Activity className="h-4 w-4" aria-hidden />} title={t("analytics.weekly_score.body")} />
      <div className="an-weight">
        <p className="an-weight__figure">
          <Figure value={weight} format={one} size="xl" />
          <span className="an-weight__unit">{unitLabel}</span>
        </p>
        <span className="an-weight__trend" data-tone={tone}>
          {change == null
            ? t("analytics.no_trend")
            : change === 0
              ? t("analytics.weight_stable")
              : `${change < 0 ? "↓" : "↑"} ${one(Math.abs(change))} ${unitLabel}`}
        </span>
      </div>
      {weight != null ? (
        <WeightScale now={weight} before={change ? weight - change : null} unit={unitLabel} />
      ) : null}
      <p className="ink-meta an-weight__scans">{t("analytics.weekly_score.body_scans", { count: scans })}</p>
    </section>
  );
}

/**
 * Intake against the target and the three macros: today's on the day view,
 * the range's totals against its whole budget on the week and month.
 */
export function NutritionCard({
  data,
  range,
  view,
}: {
  data: AnalyticsBundleDTO | null;
  range: AnalyticsRange;
  view: RangeView;
}) {
  const { t, lang } = useLang();
  const today = data?.today ?? null;
  const fmt = (n: number) => formatNumber(Math.round(n), lang);
  // On the day view the card sits right under the ring, so it plays on opening.
  const { ref, seen } = useSeen<HTMLElement>(0, range !== "day");
  if (!today) return null;
  const isDay = range === "day";
  const span = RANGE_SPAN[range];
  const consumed = isDay ? today.caloriesConsumed : view.consumed;
  const goal = isDay ? today.calorieGoal : view.budget;
  const over = goal > 0 && consumed > goal;
  const macros = [
    {
      key: "protein",
      label: t("analytics.protein"),
      value: isDay ? today.proteinG : view.protein,
      goal: today.proteinGoalG * span,
      color: "#ff6b8a",
    },
    {
      key: "carbs",
      label: t("analytics.carbs"),
      value: isDay ? today.carbsG : view.carbs,
      goal: today.carbsGoalG * span,
      color: "#ffc861",
    },
    {
      key: "fat",
      label: t("analytics.fat"),
      value: isDay ? today.fatG : view.fat,
      goal: today.fatGoalG * span,
      color: "#5aa9ff",
    },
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
    <section
      ref={ref}
      className="ink-panel an-food an-reveal ink-enter"
      data-seen={seen ? "" : undefined}
      style={{ "--i": 2 } as CSSProperties}
    >
      <CardHead icon={<Utensils className="h-4 w-4" aria-hidden />} title={t("analytics.weekly_score.food")} />
      <div className="an-food__top">
        <div className="min-w-0 flex-1">
          <p className="an-food__figure">
            <Figure value={seen ? consumed : null} format={fmt} size="lg" empty="0" />
            <span className="ink-meta">/ {fmt(goal)} kcal</span>
          </p>
          <span className="an-food__bar" data-over={over || undefined} aria-hidden>
            <span style={{ "--fill": ratio(consumed, goal) } as CSSProperties} />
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
