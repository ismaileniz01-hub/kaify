"use client";

import { useId, useMemo, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { formatDate, formatNumber } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import { hapticSelection } from "@/lib/native/haptics";
import type { RangePoint } from "@/lib/analytics/range-view";

const W = 340;
const H = 232;
const LEFT = 34;
const RIGHT = 14;
const TOP = 40;
const BASE = H - 30;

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

/** The scale's step and top: 500s up to 3,000, then 1,000s. */
function scale(max: number): { step: number; ceiling: number } {
  const step = max > 3000 ? 1000 : 500;
  return { step, ceiling: Math.max(step * 2, Math.ceil(max / step) * step) };
}

/**
 * Daily intake over the range as a lit area. The picked day carries a
 * tooltip and a dashed drop line; drag, tap or use the arrow keys to move it.
 * The line draws once when the chart appears.
 */
export function AreaChart({
  points,
  active,
  onPick,
  label,
}: {
  points: RangePoint[];
  active: number;
  onPick: (index: number) => void;
  label: string;
}) {
  const { lang } = useLang();
  const gradientId = useId();
  const glowId = useId();

  const geo = useMemo(() => {
    const { step, ceiling } = scale(Math.max(...points.map((p) => p.consumed), 1));
    const span = W - LEFT - RIGHT;
    const x = (i: number) => (points.length <= 1 ? LEFT + span / 2 : LEFT + (i / (points.length - 1)) * span);
    const y = (v: number) => BASE - (v / ceiling) * (BASE - TOP);
    const pts = points.map((p, i) => ({ x: x(i), y: y(p.consumed) }));
    const line = smoothPath(pts);
    const area = pts.length > 1 ? `${line} L ${pts.at(-1)!.x} ${BASE} L ${pts[0].x} ${BASE} Z` : "";
    const ticks: number[] = [];
    for (let v = 0; v <= ceiling; v += step) ticks.push(v);
    return { ticks, pts, line, area, x, y };
  }, [points]);

  if (points.length === 0) return null;

  const month = points.length > 7;
  const fmt = (n: number) => formatNumber(Math.round(n), lang);
  const tick = (v: number) => (v >= 1000 ? `${formatNumber(v / 1000, lang, { maximumFractionDigits: 1 })}k` : fmt(v));
  const index = Number.isFinite(active) ? Math.min(points.length - 1, Math.max(0, active)) : points.length - 1;
  const at = geo.pts[index];
  const tip = points[index];
  const tipText = `${fmt(tip.consumed)} kcal`;
  const tipWidth = tipText.length * 6.6 + 22;
  const tipX = Math.min(Math.max(at.x, LEFT + tipWidth / 2), W - RIGHT - tipWidth / 2 + 6);
  const showLabel = (i: number) => !month || i === 0 || i === points.length - 1 || (points.length - 1 - i) % 5 === 0;

  const pick = (i: number) => {
    const next = Math.min(points.length - 1, Math.max(0, i));
    if (next === index) return;
    void hapticSelection();
    onPick(next);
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
    if (event.key === "ArrowLeft") pick(index - 1);
    else if (event.key === "ArrowRight") pick(index + 1);
    else return;
    event.preventDefault();
  };

  const readout = formatDate(`${tip.date}T12:00:00`, lang, { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="an-area" data-month={month || undefined}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="an-area__svg"
        role="img"
        aria-label={`${label}: ${readout}, ${tipText}`}
        tabIndex={0}
        onPointerDown={onPointer}
        onPointerMove={onPointer}
        onKeyDown={onKey}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8b6cf0" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#8b6cf0" stopOpacity="0.02" />
          </linearGradient>
          <filter id={glowId} x="-100%" y="-100%" width="300%" height="300%">
            <feGaussianBlur stdDeviation="2.4" />
          </filter>
        </defs>

        {geo.ticks.map((v) => (
          <g key={v} className="an-area__grid">
            <line x1={LEFT} x2={W - RIGHT} y1={geo.y(v)} y2={geo.y(v)} />
            <text x={LEFT - 10} y={geo.y(v) + 4}>
              {tick(v)}
            </text>
          </g>
        ))}
        {points.map((p, i) =>
          showLabel(i) ? (
            <line key={p.date} className="an-area__vgrid" x1={geo.x(i)} x2={geo.x(i)} y1={TOP - 8} y2={BASE} />
          ) : null,
        )}

        {geo.area ? <path className="an-area__fill" d={geo.area} fill={`url(#${gradientId})`} /> : null}
        <path className="an-area__line" d={geo.line} pathLength={1} />

        <line className="an-area__cursor" x1={at.x} x2={at.x} y1={at.y + 10} y2={BASE} />

        {!month
          ? geo.pts.map((p, i) => (
              <g key={points[i].date} className="an-area__dot" style={{ "--i": i } as CSSProperties}>
                <circle cx={p.x} cy={p.y} r={5} filter={`url(#${glowId})`} className="an-area__dot-glow" />
                <circle cx={p.x} cy={p.y} r={3.6} data-empty={!points[i].logged || undefined} />
              </g>
            ))
          : null}

        <g className="an-area__pin" style={{ transform: `translate(${at.x}px, ${at.y}px)` }}>
          <circle r={13} className="an-area__pin-halo" />
          <circle r={6.5} className="an-area__pin-dot" />
        </g>

        <g className="an-area__tip" style={{ transform: `translate(${tipX}px, ${at.y - 34}px)` }}>
          <rect x={-tipWidth / 2} y={-15} width={tipWidth} height={30} rx={10} />
          <path d={`M ${at.x - tipX - 6} 14.5 L ${at.x - tipX} 21 L ${at.x - tipX + 6} 14.5`} />
          <text y={5}>{tip.logged ? tipText : "—"}</text>
        </g>

        {points.map((p, i) =>
          showLabel(i) ? (
            <text key={p.date} className="an-area__x" data-active={i === index || undefined} x={geo.x(i)} y={H - 6}>
              {month
                ? new Date(`${p.date}T12:00:00`).getDate()
                : formatDate(`${p.date}T12:00:00`, lang, { weekday: "short" }).replace(/\.$/, "")}
            </text>
          ) : null,
        )}
      </svg>
    </div>
  );
}
