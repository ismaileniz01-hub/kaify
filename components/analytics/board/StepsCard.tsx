"use client";

import { useState, type CSSProperties } from "react";
import { Footprints } from "lucide-react";
import { useScrollReveal } from "@/hooks/useScrollReveal";
import { formatDate, formatNumber } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import { percentChange, type AnalyticsRange, type RangeView } from "@/lib/analytics/range-view";
import type { AnalyticsBundleDTO } from "@/lib/services/analytics.service";
import { useTweenedNumber } from "@/components/app-ui/Figure";
import { Trend } from "./RangeHero";

function shiftDay(key: string, days: number): string {
  const date = new Date(`${key}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

type StepDay = { date: string; steps: number | null };

/**
 * The days the chart draws: the last seven for the day view, the whole
 * calendar week (days still to come left empty) and the range's 30 days.
 */
function chartDays(range: AnalyticsRange, view: RangeView, today: string, byDate: Map<string, number>): StepDay[] {
  const dates =
    range === "day"
      ? Array.from({ length: 7 }, (_, i) => shiftDay(today, i - 6))
      : view.points.map((p) => p.date);
  const days: StepDay[] = dates.map((date) => ({ date, steps: byDate.get(date) ?? 0 }));
  if (range === "week" && days.length > 0) {
    for (let i = days.length; i < 7; i += 1) days.push({ date: shiftDay(days[0].date, i), steps: null });
  }
  return days;
}

/**
 * Steps as rounded columns: the total for the range (today's count on the day
 * view) with the change from the period before, a dashed line at the daily
 * average, and a value bubble over the day picked.
 */
export function StepsCard({
  data,
  range,
  view,
  previous,
}: {
  data: AnalyticsBundleDTO | null;
  range: AnalyticsRange;
  view: RangeView;
  previous: RangeView | null;
}) {
  const { t, lang } = useLang();
  const fmt = (n: number) => formatNumber(Math.round(n), lang);
  const [picked, setPicked] = useState<{ range: AnalyticsRange; date: string } | null>(null);
  const { ref, visible } = useScrollReveal<HTMLElement>({ threshold: 0.3 });
  const history = data?.weeklySteps ?? [];
  const today = data?.today.entryDate ?? view.points.at(-1)?.date ?? "";

  const byDate = new Map(history.map((d) => [d.date, d.steps]));
  if (data?.today.steps) byDate.set(today, Math.max(byDate.get(today) ?? 0, data.today.steps));
  const days = today ? chartDays(range, view, today, byDate) : [];
  const counted = days.filter((d): d is { date: string; steps: number } => d.steps != null);
  const total = counted.reduce((sum, d) => sum + d.steps, 0);
  const average = counted.length ? total / counted.length : 0;
  const shown = range === "day" ? (byDate.get(today) ?? 0) : total;

  const shownTween = useTweenedNumber(visible ? shown : null);

  if (!today || history.every((d) => d.steps <= 0)) {
    return (
      // Same element as the full card, so the scroll observer stays attached
      // when the data arrives.
      <section
        ref={ref}
        className="ink-panel an-steps an-reveal ink-enter"
        data-seen={visible ? "" : undefined}
        style={{ "--i": 6 } as CSSProperties}
      >
        <header className="an-card-head">
          <span className="an-card-head__icon">
            <Footprints className="h-4 w-4" aria-hidden />
          </span>
          <h2 className="an-card-head__title">{t("analytics.steps")}</h2>
        </header>
        <p className="ink-meta mt-2">{t("analytics.steps_empty")}</p>
      </section>
    );
  }

  const before = previous?.points.map((p) => byDate.get(p.date) ?? 0) ?? [];
  const beforeTotal = before.reduce((sum, n) => sum + n, 0);
  const beforeShown = range === "day" ? (before.at(-1) ?? 0) : beforeTotal;
  const change = before.length ? percentChange(shown, beforeShown) : null;

  const max = Math.max(...counted.map((d) => d.steps), average, 1);
  const activeDate =
    picked && picked.range === range && days.some((d) => d.date === picked.date && d.steps != null)
      ? picked.date
      : (counted.at(-1)?.date ?? today);
  const isMonth = range === "month";
  const label = (date: string, i: number) =>
    isMonth
      ? i % 5 === 4 || i === days.length - 1
        ? formatDate(`${date}T12:00:00`, lang, { day: "numeric" })
        : ""
      : formatDate(`${date}T12:00:00`, lang, { weekday: "narrow" });

  return (
    <section
      ref={ref}
      className="ink-panel an-steps an-reveal ink-enter"
      data-seen={visible ? "" : undefined}
      style={{ "--i": 6 } as CSSProperties}
    >
      <header className="an-card-head">
        <span className="an-card-head__icon an-steps__icon">
          <Footprints className="h-4 w-4" aria-hidden />
        </span>
        <h2 className="an-card-head__title">{t("analytics.steps")}</h2>
        {change != null ? (
          <span className="an-steps__trend">
            <Trend change={change} tone={change === 0 ? "flat" : change > 0 ? "good" : "bad"}>
              {fmt(Math.abs(change))}%
            </Trend>
          </span>
        ) : null}
      </header>

      <p className="an-steps__figure">
        <span className="an-steps__num">{fmt(visible ? (shownTween ?? shown) : 0)}</span>
        <span className="an-steps__avg">
          {t("analytics.avg_steps")} {fmt(average)}
        </span>
      </p>

      <div className="an-steps__chart" data-month={isMonth || undefined}>
        <span
          className="an-steps__avg-line"
          style={{ "--h": average / max } as CSSProperties}
          aria-hidden
        />
        <ol className="an-steps__cols">
          {days.map((d, i) => {
            const active = d.date === activeDate;
            const edge = i === 0 ? "start" : i === days.length - 1 ? "end" : undefined;
            return (
              <li key={d.date} style={{ "--h": (d.steps ?? 0) / max, "--i": i } as CSSProperties}>
                <button
                  type="button"
                  className="an-steps__col"
                  data-active={active || undefined}
                  data-future={d.steps == null || undefined}
                  disabled={d.steps == null}
                  onClick={() => setPicked({ range, date: d.date })}
                  aria-pressed={active}
                  aria-label={`${formatDate(`${d.date}T12:00:00`, lang, { weekday: "long", day: "numeric", month: "long" })}: ${fmt(d.steps ?? 0)}`}
                >
                  <span className="an-steps__track">
                    <span className="an-steps__fill" />
                  </span>
                  {active && d.steps != null ? (
                    <span className="an-steps__bubble" data-edge={edge}>
                      {fmt(d.steps)}
                    </span>
                  ) : null}
                </button>
                <span className="an-steps__label" data-active={active || undefined} aria-hidden>
                  {label(d.date, i)}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
