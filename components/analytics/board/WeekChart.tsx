"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { Figure } from "@/components/app-ui/Figure";
import { Segmented } from "@/components/app-ui/Segmented";
import { formatDate, formatNumber, localeFor } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import { hapticSelection } from "@/lib/native/haptics";
import { buildStepsChart, periodAvailable, weekdayLabel, type StepsPeriod } from "@/lib/analytics/steps-chart";
import { buildWeekSlots, chartCeiling, lastPastIndex, slotAt } from "@/lib/analytics/week-slots";
import type { CalorieDayDTO, WeeklyStepsDTO } from "@/lib/services/analytics.service";
import { stripTrendArrow } from "./trend";

type Metric = "calories" | "steps";

type Column = {
  key: string;
  label: string;
  value: number;
  /** Dashed reference for this column (goal or average). */
  reference: number | null;
  future: boolean;
  empty: boolean;
  readout: string;
  sub?: { label: string; value: number };
};

const W = 320;
const H = 150;
const TOP = 6;
const BASE = H - 2;

function useColumns(metric: Metric, period: StepsPeriod, history: CalorieDayDTO[], steps: WeeklyStepsDTO) {
  const { t, lang } = useLang();
  return useMemo((): { columns: Column[]; start: number; avg?: number; trend?: number | null } => {
    const locale = localeFor(lang);
    if (metric === "calories") {
      const slots = buildWeekSlots(history);
      return {
        start: lastPastIndex(slots),
        columns: slots.map((slot) => ({
          key: slot.date,
          label: weekdayLabel(slot.date, locale),
          value: slot.consumed,
          reference: slot.goal || null,
          future: !slot.past,
          empty: slot.past && !slot.logged,
          readout: formatDate(`${slot.date}T12:00:00`, lang, { weekday: "long", day: "numeric", month: "short" }),
          sub: { label: t("analytics.history.workout_burn"), value: slot.burned },
        })),
      };
    }
    const view = buildStepsChart(steps, period, lang);
    if (!view) return { columns: [], start: 0 };
    const tail = period === "W" ? steps.slice(-7) : [];
    return {
      start: view.values.length - 1,
      avg: view.avg,
      trend: view.trendPct,
      columns: view.values.map((value, i) => ({
        key: `${period}-${i}`,
        label: view.labels[i],
        value,
        reference: view.avg,
        future: false,
        empty: value <= 0,
        readout: tail[i]
          ? formatDate(`${tail[i].date}T12:00:00`, lang, { weekday: "long", day: "numeric", month: "short" })
          : view.labels[i],
      })),
    };
  }, [metric, period, history, steps, lang, t]);
}

export function WeekChart({
  history,
  steps,
  onOpenHistory,
}: {
  history: CalorieDayDTO[];
  steps: WeeklyStepsDTO;
  onOpenHistory?: () => void;
}) {
  const { t, lang } = useLang();
  const [metric, setMetric] = useState<Metric>("calories");
  const [period, setPeriod] = useState<StepsPeriod>("W");
  const { columns, start, trend } = useColumns(metric, period, history, steps);
  const [selected, setSelected] = useState(start);
  const plotRef = useRef<HTMLDivElement>(null);
  const scrubbing = useRef(false);

  useEffect(() => setSelected(start), [start, metric, period]);

  const ceiling = chartCeiling(columns.flatMap((c) => [c.value, c.reference ?? 0]));
  const y = (v: number) => BASE - (v / ceiling) * (BASE - TOP);
  const slotW = columns.length ? W / columns.length : W;
  const barW = Math.min(26, slotW * 0.56);
  const current = columns[Math.min(selected, columns.length - 1)];
  const unit = metric === "calories" ? "kcal" : t("analytics.steps").toLowerCase();

  const pick = (index: number) => {
    const next = Math.max(0, Math.min(columns.length - 1, index));
    if (next === selected || columns[next]?.future) return;
    setSelected(next);
    void hapticSelection();
  };

  const fromPointer = (event: PointerEvent<HTMLDivElement>) => {
    const rect = plotRef.current?.getBoundingClientRect();
    if (!rect) return;
    pick(slotAt(event.clientX - rect.left, rect.width, columns.length));
  };

  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const forward = "ArrowRight";
    const back = "ArrowLeft";
    if (event.key === forward) pick(selected + 1);
    else if (event.key === back) pick(selected - 1);
    else return;
    event.preventDefault();
  };

  const periods = (["W", "M", "3M"] as const).filter((p) => periodAvailable(steps, p));
  const valueText = current
    ? `${current.readout}: ${formatNumber(Math.round(current.value), lang)} ${unit}`
    : t("analytics.no_trend");

  // A smooth line through the bar tops: the week's shape at a glance.
  const tops = columns
    .map((col, i) => (col.future || col.empty ? null : { x: slotW * i + slotW / 2, y: y(col.value) - 6 }))
    .filter((p): p is { x: number; y: number } => p != null);
  const shapePath =
    tops.length > 1
      ? tops.reduce((d, p, i) => {
          if (i === 0) return `M${p.x},${p.y}`;
          const prev = tops[i - 1];
          const mx = (prev.x + p.x) / 2;
          return `${d} C${mx},${prev.y} ${mx},${p.y} ${p.x},${p.y}`;
        }, "")
      : null;

  return (
    <section className="ink-panel an-chart ink-enter" style={{ "--i": 1 } as CSSProperties} aria-labelledby="an-week-title">
      <div className="an-chart__head">
        <h2 id="an-week-title" className="ink-heading">
          {metric === "calories" ? t("analytics.weekly_energy.title") : t("analytics.weekly_chart")}
        </h2>
        <Segmented
          label={t("analytics.weekly_chart")}
          value={metric}
          onChange={setMetric}
          options={[
            { value: "calories", label: t("analytics.calories") },
            { value: "steps", label: t("analytics.steps") },
          ]}
        />
      </div>

      {columns.length === 0 ? (
        <p className="ink-meta an-chart__empty">
          {metric === "calories" ? t("analytics.history.empty") : t("analytics.steps_empty")}
        </p>
      ) : (
        <>
          <div className="an-chart__readout" aria-hidden>
            <p className="ink-meta">{current?.readout}</p>
            <div className="an-chart__figures">
              <Figure value={current ? Math.round(current.value) : null} format={(n) => formatNumber(Math.round(n), lang)} size="lg" unit={unit} />
              {current?.reference ? (
                <span className="an-chart__ref">
                  {metric === "calories" ? "/" : t("analytics.avg_steps")} {formatNumber(Math.round(current.reference), lang)}
                </span>
              ) : null}
            </div>
            {metric === "calories" && current?.sub ? (
              <p className="an-chart__sub">
                <span className="ink-dot" data-coach="alex" />
                {current.sub.label}
                <Figure value={current.sub.value} format={(n) => formatNumber(Math.round(n), lang)} size="sm" unit="kcal" />
              </p>
            ) : metric === "steps" && trend != null ? (
              <p className="an-chart__sub">
                <span className="ink-delta" data-tone={trend > 0 ? "good" : trend < 0 ? "bad" : "flat"}>
                  {trend > 0 ? "↑" : trend < 0 ? "↓" : "→"}
                </span>
                {stripTrendArrow(
                  t(period === "W" ? "analytics.vs_week" : period === "M" ? "analytics.vs_month" : "analytics.vs_quarter", {
                    percent: Math.abs(trend),
                  }),
                )}
              </p>
            ) : null}
          </div>

          <div
            ref={plotRef}
            className="an-chart__plot"
            dir="ltr"
            role="slider"
            tabIndex={0}
            aria-label={t("analytics.weekly_chart")}
            aria-valuemin={0}
            aria-valuemax={columns.length - 1}
            aria-valuenow={selected}
            aria-valuetext={valueText}
            onKeyDown={onKey}
            onPointerDown={(e) => {
              scrubbing.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              fromPointer(e);
            }}
            onPointerMove={(e) => {
              if (scrubbing.current || e.pointerType === "mouse") fromPointer(e);
            }}
            onPointerUp={() => (scrubbing.current = false)}
            onPointerCancel={() => (scrubbing.current = false)}
          >
            <svg key={`${metric}-${period}`} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
              <defs>
                <linearGradient id="an-bar-calories" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#7cf0c4" />
                  <stop offset="100%" stopColor="#1f9e6b" stopOpacity="0.55" />
                </linearGradient>
                <linearGradient id="an-bar-steps" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ff9a8b" />
                  <stop offset="100%" stopColor="#c23a46" stopOpacity="0.55" />
                </linearGradient>
              </defs>
              <line x1="0" x2={W} y1={BASE} y2={BASE} className="an-chart__axis" />
              {columns.map((col, i) => {
                const cx = slotW * i + slotW / 2;
                const top = y(col.value);
                const over =
                  metric === "calories" && col.reference != null && col.value > col.reference ? y(col.reference) : null;
                return (
                  <g key={col.key} className="an-chart__col" data-selected={i === selected || undefined}>
                    {col.reference ? (
                      <line
                        x1={cx - slotW / 2 + 3}
                        x2={cx + slotW / 2 - 3}
                        y1={y(col.reference)}
                        y2={y(col.reference)}
                        className="an-chart__goal"
                      />
                    ) : null}
                    {col.future || col.empty ? (
                      <rect x={cx - barW / 2} y={BASE - 3} width={barW} height={3} rx={1.5} className="an-chart__stub" />
                    ) : (
                      <>
                        <rect
                          x={cx - barW / 2}
                          y={top}
                          width={barW}
                          height={Math.max(2, BASE - top)}
                          rx={4}
                          className="an-chart__bar"
                          fill={`url(#an-bar-${metric})`}
                          style={{ animationDelay: `${180 + i * Math.min(70, 420 / columns.length)}ms` }}
                        />
                        {over != null ? (
                          <rect
                            x={cx - barW / 2}
                            y={top}
                            width={barW}
                            height={Math.max(0, over - top)}
                            rx={4}
                            className="an-chart__over"
                            style={{ animationDelay: `${180 + i * Math.min(70, 420 / columns.length)}ms` }}
                          />
                        ) : null}
                      </>
                    )}
                  </g>
                );
              })}
              {shapePath ? <path d={shapePath} pathLength={1} vectorEffect="non-scaling-stroke" className="an-chart__trend" data-metric={metric} /> : null}
            </svg>
            <div className="an-chart__labels" style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}>
              {columns.map((col, i) => (
                <span key={col.key} data-selected={i === selected || undefined} data-future={col.future || undefined}>
                  {col.label}
                </span>
              ))}
            </div>
          </div>

          <div className="an-chart__foot">
            {metric === "steps" && periods.length > 1 ? (
              <Segmented
                label={t("analytics.weekly_chart")}
                value={period}
                onChange={setPeriod}
                options={periods.map((p) => ({ value: p, label: p }))}
              />
            ) : (
              <span className="an-chart__legend">
                <span className="an-chart__legend-goal" aria-hidden />
                {metric === "calories" ? t("analytics.history.intake_target") : t("analytics.avg_steps")}
              </span>
            )}
            {metric === "calories" && onOpenHistory ? (
              <button type="button" className="an-link" onClick={onOpenHistory}>
                {t("analytics.history.title")}
              </button>
            ) : null}
          </div>
        </>
      )}
    </section>
  );
}
