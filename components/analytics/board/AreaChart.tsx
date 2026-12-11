"use client";

import { useId, useMemo, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { formatDate, formatNumber, localeFor } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import { hapticSelection } from "@/lib/native/haptics";
import { weekdayLabel } from "@/lib/analytics/steps-chart";
import type { RangePoint } from "@/lib/analytics/range-view";

const W = 320;
const H = 168;
const LEFT = 30;
const RIGHT = 8;
const TOP = 30;
const BASE = H - 22;

/** A smooth line through the points (Catmull-Rom turned into cubic Béziers). */
function smoothPath(pts: { x: number; y: number }[]): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${c1x} ${c1y} ${c2x} ${c2y} ${p2.x} ${p2.y}`;
  }
  return d;
}

/** Rounds the top of the scale up to a tidy number (500s, then 1000s). */
function niceCeiling(max: number): number {
  const step = max > 4000 ? 1000 : 500;
  return Math.max(step, Math.ceil(max / step) * step);
}

/**
 * Daily intake over the range as a lit area: drag or tap to read a day, the
 * dashed line is the intake target. The line draws once when it appears.
 */
export function AreaChart({ points, label }: { points: RangePoint[]; label: string }) {
  const { lang } = useLang();
  const gradientId = useId();
  const [picked, setPicked] = useState<number | null>(null);
  const active = picked ?? Math.max(0, points.length - 1);

  const geo = useMemo(() => {
    const ceiling = niceCeiling(Math.max(...points.map((p) => Math.max(p.consumed, p.goal)), 1));
    const span = W - LEFT - RIGHT;
    const x = (i: number) => (points.length <= 1 ? LEFT + span / 2 : LEFT + (i / (points.length - 1)) * span);
    const y = (v: number) => BASE - (v / ceiling) * (BASE - TOP);
    const pts = points.map((p, i) => ({ x: x(i), y: y(p.consumed) }));
    const line = smoothPath(pts);
    const area = pts.length > 1 ? `${line} L ${pts.at(-1)!.x} ${BASE} L ${pts[0].x} ${BASE} Z` : "";
    const goal = points.at(-1)?.goal ?? 0;
    return { ceiling, pts, line, area, x, goalY: goal > 0 ? y(goal) : null };
  }, [points]);

  if (points.length === 0) return null;

  const locale = localeFor(lang);
  const month = points.length > 7;
  const fmt = (n: number) => formatNumber(Math.round(n), lang);
  const ticks = [geo.ceiling, geo.ceiling / 2, 0];
  const at = geo.pts[active];
  const tip = points[active];
  const tipX = Math.min(Math.max(at.x, LEFT + 34), W - RIGHT - 34);

  const pick = (i: number) => {
    const next = Math.min(points.length - 1, Math.max(0, i));
    if (next !== active) void hapticSelection();
    setPicked(next);
  };

  const onPointer = (event: PointerEvent<SVGSVGElement>) => {
    if (event.type === "pointermove" && event.buttons === 0 && event.pointerType !== "mouse") return;
    const box = event.currentTarget.getBoundingClientRect();
    const vx = ((event.clientX - box.left) / box.width) * W;
    let best = 0;
    geo.pts.forEach((p, i) => {
      if (Math.abs(p.x - vx) < Math.abs(geo.pts[best].x - vx)) best = i;
    });
    pick(best);
  };

  const onKey = (event: KeyboardEvent<SVGSVGElement>) => {
    if (event.key === "ArrowLeft") pick(active - 1);
    else if (event.key === "ArrowRight") pick(active + 1);
    else return;
    event.preventDefault();
  };

  const readout = formatDate(`${tip.date}T12:00:00`, lang, { weekday: "short", day: "numeric", month: "short" });

  return (
    <div className="an-area" data-month={month || undefined}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="an-area__svg"
        role="img"
        aria-label={`${label}: ${readout}, ${fmt(tip.consumed)} kcal`}
        tabIndex={0}
        onPointerDown={onPointer}
        onPointerMove={onPointer}
        onKeyDown={onKey}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0" />
          </linearGradient>
        </defs>

        {ticks.map((v) => (
          <g key={v} className="an-area__grid">
            <line x1={LEFT} x2={W - RIGHT} y1={BASE - (v / geo.ceiling) * (BASE - TOP)} y2={BASE - (v / geo.ceiling) * (BASE - TOP)} />
            <text x={LEFT - 6} y={BASE - (v / geo.ceiling) * (BASE - TOP) + 3}>
              {v >= 1000 ? `${formatNumber(v / 1000, lang, { maximumFractionDigits: 1 })}k` : fmt(v)}
            </text>
          </g>
        ))}

        {geo.goalY != null ? (
          <line className="an-area__goal" x1={LEFT} x2={W - RIGHT} y1={geo.goalY} y2={geo.goalY} />
        ) : null}

        {geo.area ? <path className="an-area__fill" d={geo.area} fill={`url(#${gradientId})`} /> : null}
        <path className="an-area__line" d={geo.line} pathLength={1} />

        <line className="an-area__cursor" x1={at.x} x2={at.x} y1={at.y} y2={BASE} />

        {!month
          ? geo.pts.map((p, i) => (
              <circle
                key={points[i].date}
                className="an-area__dot"
                data-empty={!points[i].logged || undefined}
                cx={p.x}
                cy={p.y}
                r={3.5}
                style={{ "--i": i } as CSSProperties}
              />
            ))
          : null}
        <circle className="an-area__pin" cx={at.x} cy={at.y} r={6} />

        <g className="an-area__tip" transform={`translate(${tipX} ${Math.max(14, at.y - 22)})`}>
          <rect x={-34} y={-12} width={68} height={22} rx={11} />
          <text y={3}>{tip.logged ? `${fmt(tip.consumed)}` : "—"}</text>
        </g>

        {points.map((p, i) =>
          !month || i === 0 || i === points.length - 1 || i % 5 === 0 ? (
            <text
              key={p.date}
              className="an-area__x"
              data-active={i === active || undefined}
              x={geo.x(i)}
              y={H - 4}
            >
              {month ? new Date(`${p.date}T12:00:00`).getDate() : weekdayLabel(p.date, locale)}
            </text>
          ) : null,
        )}
      </svg>
      <p className="ink-meta an-area__readout" aria-hidden>
        {readout}
      </p>
    </div>
  );
}
