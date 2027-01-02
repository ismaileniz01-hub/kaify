"use client";

import { weightTrendTone } from "@/lib/analytics/weight-trend-tone";
import type { PrimaryGoal } from "@/lib/validations/goals.schema";
import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { BarChart3, ChevronRight, Flame, PersonStanding } from "lucide-react";
import { apiGet } from "@/lib/api/client";
import {
  ANALYTICS_UPDATED_EVENT,
  readAnalyticsCache,
  writeAnalyticsCache,
} from "@/lib/analytics-client-cache";
import { CONTACTS } from "@/lib/contacts";
import { daypartFor, type Daypart } from "@/lib/home/home-day";
import { hapticSelection } from "@/lib/native/haptics";
import { formatDate, formatNumber } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import { dispatchOfflineRetry, OFFLINE_RETRY_EVENT } from "@/lib/offline-retry";
import { publicAssetUrl } from "@/lib/public-asset-url";
import type { AnalyticsBundleDTO, CalorieDayDTO } from "@/lib/services/analytics.service";
import { InlineAlert } from "@/components/InlineAlert";
import { PremiumImage } from "@/components/ui/PremiumImage";
import { LB_PER_KG } from "@/lib/units";

const RING_R = 45;
const RING_C = 2 * Math.PI * RING_R;
/** A day within this share of the goal counts as "on goal". */
const ON_GOAL_BAND = 0.1;

/** The part of the day, known only after mount so server and client agree. */
export function useDaypart(): Daypart | null {
  const [part, setPart] = useState<Daypart | null>(null);
  useEffect(() => {
    const update = () => setPart(daypartFor(new Date().getHours()));
    update();
    const timer = window.setInterval(update, 5 * 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return part;
}

const tapFeedback = () => {
  void hapticSelection();
};

function reducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * The analysis bundle, shared with the Analysis page through its session
 * cache: shown at once from the cache, refreshed in the background, and
 * refetched when a chat confirmation changes the day.
 */
export function useHomeAnalytics(enabled: boolean): { data: AnalyticsBundleDTO | null; failed: boolean } {
  const [data, setData] = useState<AnalyticsBundleDTO | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    setData((current) => current ?? readAnalyticsCache());
    const load = () => {
      setFailed(false);
      void apiGet<AnalyticsBundleDTO>("/api/analytics")
        .then((bundle) => {
          if (!alive) return;
          writeAnalyticsCache(bundle);
          setData(bundle);
        })
        .catch(() => {
          // The cards keep what they have; home's own figures still show.
          if (alive) setFailed(true);
        });
    };
    load();
    window.addEventListener(ANALYTICS_UPDATED_EVENT, load);
    window.addEventListener(OFFLINE_RETRY_EVENT, load);
    return () => {
      alive = false;
      window.removeEventListener(ANALYTICS_UPDATED_EVENT, load);
      window.removeEventListener(OFFLINE_RETRY_EVENT, load);
    };
  }, [enabled]);
  return { data, failed };
}

const COUNT_MS = 1400;

/**
 * Counts a figure up to `target` once `start` is true (ease-out cubic, the
 * curve the ring fills on), handing each step to `paint`, which writes the
 * text straight into the page. Re-rendering the card on every frame would
 * cost a phone main-thread time while home is still coming in.
 */
function useCountUp(target: number, start: boolean, paint: (value: number) => void): void {
  const from = useRef(0);
  const paintRef = useRef(paint);
  useLayoutEffect(() => {
    paintRef.current = paint;
  });
  // Before the first paint, so the figure never flashes empty.
  useLayoutEffect(() => {
    paintRef.current(from.current);
  }, []);
  useEffect(() => {
    if (!start) return;
    if (reducedMotion()) {
      from.current = target;
      paintRef.current(target);
      return;
    }
    const begin = performance.now();
    const origin = from.current;
    let frame = 0;
    const tick = (now: number) => {
      const k = Math.min((now - begin) / COUNT_MS, 1);
      const next = origin + (target - origin) * (1 - Math.pow(1 - k, 3));
      from.current = next;
      paintRef.current(next);
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, start]);
}

/** The ring's 40 ticks never change: worked out once. */
const RING_TICKS = Array.from({ length: 40 }, (_, i) => {
  const a = (i / 40) * Math.PI * 2;
  const r1 = i % 5 === 0 ? 58 : 56.5;
  return { x1: 58 + 54.5 * Math.sin(a), y1: 58 - 54.5 * Math.cos(a), x2: 58 + r1 * Math.sin(a), y2: 58 - r1 * Math.cos(a) };
});

/* ------------------------------------------------------------------ hero */

/** "Good morning," above the name, split wherever the language puts the name. */
export function splitGreeting(template: string, name: string): { lead: string; name: string } {
  const marker = "\u0000";
  const filled = template.replace("{name}", marker);
  const [before = "", after = ""] = filled.split(marker);
  const lead = `${before}${after}`.replace(/^[\s,،、]+|[\s,،、!]+$/gu, "");
  return { lead, name: name.trim() };
}

/** Server quotes read `"Text" — Author`. */
export function splitQuote(raw: string): { text: string; author: string | null } {
  const trimmed = raw.trim();
  const at = trimmed.lastIndexOf(" — ");
  const body = at > 0 ? trimmed.slice(0, at) : trimmed;
  const author = at > 0 ? trimmed.slice(at + 3).trim() : null;
  return { text: body.replace(/^["“„«]+|["”»]+$/gu, "").trim(), author: author || null };
}

const ORBITS = [
  { rx: 48, ry: 18, coach: "kai", dur: 9, begin: -1 },
  { rx: 82, ry: 31, coach: "maya", dur: 15, begin: -9 },
  { rx: 118, ry: 44, coach: "leo", dur: 22, begin: -4 },
  { rx: 156, ry: 58, coach: "alex", dur: 31, begin: -20 },
] as const;
const ORBIT_CX = 210;
const ORBIT_CY = 110;

/**
 * The four coach lights from the opening, settled into orbit around Kai's
 * light. Built so a phone's GPU does all of it: each light turns on a circle
 * that is squashed into the orbit's ellipse, while the light itself turns
 * back and un-squashes, so it stays round and only its position follows the
 * ellipse. Nothing here repaints once it is on screen.
 */
function CoachOrbit() {
  return (
    <div className="hb-orbit" aria-hidden>
      <svg className="hb-orbit__dots" viewBox="0 0 320 260" focusable="false">
        <defs>
          <pattern id="hb-dotgrid" width="11" height="11" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="0.8" fill="rgb(214 196 255 / 0.35)" />
          </pattern>
        </defs>
        <rect width="320" height="260" fill="url(#hb-dotgrid)" />
      </svg>
      <div className="hb-orbit__tilt">
        <div className="hb-orbit__spin">
          <svg className="hb-orbit__rings" viewBox="0 0 320 260" focusable="false">
            {ORBITS.map((o, i) => (
              <ellipse key={o.coach} cx={ORBIT_CX} cy={ORBIT_CY} rx={o.rx} ry={o.ry} data-dash={i % 2 ? "" : undefined} />
            ))}
          </svg>
          <span className="hb-orbit__wave" />
          <span className="hb-orbit__core" />
          {ORBITS.map((o) => (
            <span
              key={o.coach}
              className="hb-orbit__path"
              style={
                {
                  "--squash": o.ry / o.rx,
                  "--unsquash": o.rx / o.ry,
                  "--rx": `${o.rx}px`,
                  "--dur": `${o.dur}s`,
                  "--begin": `${o.begin}s`,
                } as CSSProperties
              }
            >
              <span className="hb-orbit__rotor">
                <span className="hb-orbit__arm">
                  <span className="hb-orbit__planet" data-coach={o.coach} />
                </span>
              </span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function HomeHero({
  greeting,
  quote,
  children,
}: {
  greeting: { lead: string; name: string };
  quote: string;
  children?: ReactNode;
}) {
  const { text, author } = splitQuote(quote);
  return (
    <section className="hb-hero">
      <span className="hb-hero__glow" data-glow="a" aria-hidden />
      <span className="hb-hero__glow" data-glow="b" aria-hidden />
      <CoachOrbit />
      {greeting.name ? (
        <>
          <p className="hb-hero__lead ink-enter">{greeting.lead}</p>
          <h1 className="hb-hero__name">{greeting.name}</h1>
        </>
      ) : (
        <h1 className="hb-hero__name">{greeting.lead || " "}</h1>
      )}
      {text ? (
        <blockquote className="hb-quote">
          <p>{text}</p>
          {author ? <cite>— {author}</cite> : null}
        </blockquote>
      ) : null}
      {children}
    </section>
  );
}

/* --------------------------------------------------------------- calories */

type Macros = { protein: number; carbs: number; fat: number };
type MacroGoals = { protein: number; carbs: number; fat: number };

function CardHead({ icon, title, tint, aside }: { icon: ReactNode; title: string; tint?: string; aside?: ReactNode }) {
  return (
    <div className="hb-head">
      <span className="hb-head__icon" style={tint ? ({ "--tint": tint } as CSSProperties) : undefined} aria-hidden>
        {icon}
      </span>
      <h2 className="hb-head__title">{title}</h2>
      {aside}
    </div>
  );
}

export function CalorieCard({
  eaten,
  goal,
  macros,
  macroGoals,
  ready,
}: {
  eaten: number;
  goal: number;
  macros: Macros;
  macroGoals: MacroGoals;
  ready: boolean;
}) {
  const { t, lang } = useLang();
  const safeGoal = Math.max(goal, 1);
  // The ring and its head are drawn at their final place and slide there by
  // CSS transition once home is in; the figures count up alongside.
  const progress = ready ? Math.min(eaten / safeGoal, 1) : 0;
  const done = eaten >= goal && goal > 0;
  const over = Math.max(Math.round(eaten) - goal, 0);
  const int = (n: number) => formatNumber(Math.round(n), lang);

  const figRef = useRef<HTMLSpanElement>(null);
  const leftRef = useRef<HTMLSpanElement>(null);
  const pctRef = useRef<HTMLSpanElement>(null);
  useCountUp(eaten, ready, (value) => {
    if (figRef.current) figRef.current.textContent = int(value);
    if (pctRef.current) pctRef.current.textContent = `${Math.round(Math.min(value / safeGoal, 1) * 100)}%`;
    if (leftRef.current) {
      leftRef.current.textContent =
        over > 0
          ? t("analytics.weekly_energy.over", { value: int(over) })
          : t("analytics.weekly_energy.remaining", { value: int(Math.max(goal - Math.round(value), 0)) });
    }
  });

  // Each macro's share of the calories eaten: protein and carbs 4 kcal/g, fat 9.
  const kcal = [macros.protein * 4, macros.carbs * 4, macros.fat * 9];
  const kcalTotal = kcal[0] + kcal[1] + kcal[2];
  const shares = kcalTotal > 0 ? kcal.map((k) => k / kcalTotal) : [1, 0, 0];
  const arcTotal = progress * RING_C;
  let at = 0;
  const segments = shares.map((share, i) => {
    const length = arcTotal * share;
    const visible = length - 12; // room for the round caps and a small gap
    const seg = { key: i, dash: Math.max(visible, 0), offset: -(at + 6), show: visible > 0 };
    at += length;
    return seg;
  });

  const rows = [
    { key: "protein", label: t("analytics.protein"), value: macros.protein, goal: macroGoals.protein, coach: "kai" },
    { key: "carbs", label: t("analytics.carbs"), value: macros.carbs, goal: macroGoals.carbs, coach: "gold" },
    { key: "fat", label: t("analytics.fat"), value: macros.fat, goal: macroGoals.fat, coach: "leo" },
  ];

  return (
    <section className="hb-card hb-cal ink-enter" data-done={done || undefined} style={{ "--i": 1 } as CSSProperties}>
      <span className="hb-sweep" aria-hidden />
      <CardHead
        icon={<Flame className="h-4 w-4" strokeWidth={2.2} />}
        title={t("analytics.calories")}
        tint="var(--ember)"
        aside={<span className="hb-chip hb-chip--quiet">{t("home.today")}</span>}
      />
      <div className="hb-cal__body">
        <div>
          <p className="hb-cal__fig">
            <span ref={figRef} className="hb-num" />
            <span className="hb-cal__unit">kcal</span>
          </p>
          <p className="hb-cal__meta">
            <span ref={leftRef} className="hb-chip hb-chip--left" />
            <span>
              {t("home.goal")} <span className="hb-num hb-num--small">{int(goal)}</span>
            </span>
          </p>
        </div>
        <div className="hb-ring">
          <svg viewBox="0 0 116 116" aria-hidden focusable="false">
            <defs>
              <linearGradient id="hb-gold" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#e0a13a" />
                <stop offset="1" stopColor="#ffe0a0" />
              </linearGradient>
            </defs>
            <g className="hb-ring__ticks">
              {RING_TICKS.map((tick, i) => (
                <line key={i} {...tick} />
              ))}
            </g>
            <circle className="hb-ring__track" cx="58" cy="58" r={RING_R} />
            <g transform="rotate(-90 58 58)">
              {segments.map((seg) => (
                <circle
                  key={seg.key}
                  className="hb-ring__seg"
                  data-macro={rows[seg.key].key}
                  cx="58"
                  cy="58"
                  r={RING_R}
                  style={{ strokeDasharray: `${seg.dash} ${RING_C}`, strokeDashoffset: seg.offset }}
                  opacity={seg.show ? undefined : 0}
                />
              ))}
              <circle
                className="hb-ring__gold"
                cx="58"
                cy="58"
                r={RING_R}
                style={{ strokeDasharray: `${RING_C} ${RING_C}`, strokeDashoffset: RING_C * (1 - progress) }}
              />
            </g>
          </svg>
          <span className="hb-ring__glow" aria-hidden />
          <span className="hb-ring__head" style={{ rotate: `${progress * 360}deg` }} aria-hidden>
            <i className="hb-ring__halo" />
            <i className="hb-ring__dot" />
          </span>
          <p className="hb-ring__in">
            <span ref={pctRef} className="hb-num" />
            <small>{t("home.v2.of_goal")}</small>
          </p>
          {done ? (
            <span className="hb-ring__burst" aria-hidden>
              {Array.from({ length: 18 }, (_, i) => (
                <i key={i} style={{ "--a": `${i * 20}deg`, "--k": i } as CSSProperties} />
              ))}
            </span>
          ) : null}
        </div>
      </div>
      <div className="hb-macros">
        {rows.map((row, i) => (
          <div key={row.key} className="hb-macro" data-macro={row.key} style={{ "--k": i } as CSSProperties}>
            <p className="hb-macro__label">{row.label}</p>
            <p className="hb-macro__value">
              <span className="hb-num">{int(row.value)}</span>
              {row.goal > 0 ? <small>/{int(row.goal)} g</small> : <small>g</small>}
            </p>
            <span className="hb-macro__bar">
              <b
                style={
                  {
                    "--fill": ready && row.goal > 0 ? `${Math.min((row.value / row.goal) * 100, 100)}%` : "0%",
                  } as CSSProperties
                }
              />
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------- week */

const W = 320;
const H = 150;
const TOP = 14;
const BOT = 122;

/** The week card's frame with still blocks, while the analytics bundle loads. */
export function WeekCardPlaceholder({ failed }: { failed: boolean }) {
  const { t } = useLang();
  if (failed) {
    return (
      <section className="hb-card hb-week">
        <CardHead icon={<BarChart3 className="h-4 w-4" strokeWidth={2.2} />} title={t("home.weekly_review.label")} />
        <InlineAlert className="mt-3" message={t("analytics.error.load")} onRetry={dispatchOfflineRetry} />
      </section>
    );
  }
  return (
    <section className="hb-card hb-week" aria-hidden>
      <CardHead icon={<BarChart3 className="h-4 w-4" strokeWidth={2.2} />} title={t("home.weekly_review.label")} />
      <div className="hb-week__sum">
        <span className="inline-block h-7 w-20 premium-skeleton rounded-full" />
      </div>
      <div className="mt-3 premium-skeleton rounded-[var(--r-panel)]" style={{ height: "9.375rem" }} />
    </section>
  );
}

export function WeekCard({ days, todayIso }: { days: CalorieDayDTO[]; todayIso: string }) {
  const { t, lang } = useLang();
  const [hover, setHover] = useState<number | null>(null);
  const chartRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = chartRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const model = useMemo(() => {
    const todayIndex = days.findIndex((d) => d.date === todayIso);
    const values = days.map((d, i) => {
      if (todayIndex >= 0 && i > todayIndex) return null; // the rest of the week is still ahead
      if (i === todayIndex) return d.caloriesConsumed;
      return d.foodLogged ? d.caloriesConsumed : null;
    });
    const goal = days[Math.max(todayIndex, 0)]?.calorieGoal || days[0]?.calorieGoal || 0;
    const logged = values.filter((v): v is number => v != null && v > 0);
    const average = logged.length ? logged.reduce((a, b) => a + b, 0) / logged.length : null;
    const onGoal = values.filter(
      (v, i) => v != null && i !== todayIndex && goal > 0 && Math.abs(v - goal) <= goal * ON_GOAL_BAND,
    ).length;
    const peak = Math.max(goal, ...logged, 1);
    const lo = Math.max(0, Math.min(...(logged.length ? logged : [goal])) * 0.8);
    const hi = peak * 1.05;
    const x = (i: number) => 10 + i * ((W - 20) / Math.max(days.length - 1, 1));
    const y = (v: number) => BOT - ((v - lo) / Math.max(hi - lo, 1)) * (BOT - TOP);
    return { todayIndex, values, goal, average, onGoal, x, y };
  }, [days, todayIso]);

  const { todayIndex, values, goal, average, onGoal, x, y } = model;
  const points = values
    .map((v, i) => (v == null ? null : { i, px: x(i), py: y(v) }))
    .filter((p): p is { i: number; px: number; py: number } => p != null);
  const seg = (a: { px: number; py: number }, b: { px: number; py: number }) => {
    const cx = (a.px + b.px) / 2;
    return ` C${cx} ${a.py} ${cx} ${b.py} ${b.px} ${b.py}`;
  };
  const last = points[points.length - 1];
  const todayIsLast = last != null && last.i === todayIndex;
  const settled = todayIsLast ? points.slice(0, -1) : points;
  let line = settled.length ? `M${settled[0].px} ${settled[0].py}` : "";
  for (let i = 1; i < settled.length; i++) line += seg(settled[i - 1], settled[i]);
  const prev = settled[settled.length - 1];
  const todayLine = todayIsLast && prev ? `M${prev.px} ${prev.py}${seg(prev, last)}` : "";
  let full = points.length ? `M${points[0].px} ${points[0].py}` : "";
  for (let i = 1; i < points.length; i++) full += seg(points[i - 1], points[i]);
  const area = points.length > 1 ? `${full} L${last.px} ${BOT} L${points[0].px} ${BOT} Z` : "";
  const goalY = goal > 0 ? y(goal) : null;
  const int = (n: number) => formatNumber(Math.round(n), lang);
  // The same curve in the chart's real pixels, for the light that travels it.
  let flowPath = "";
  if (box && settled.length > 1) {
    const sx = box.w / W;
    const sy = box.h / H;
    const scaled = settled.map((p) => ({ px: p.px * sx, py: p.py * sy }));
    flowPath = `M${scaled[0].px} ${scaled[0].py}`;
    for (let i = 1; i < scaled.length; i++) flowPath += seg(scaled[i - 1], scaled[i]);
  }
  // The area's outline as a mask image, so the sheen can glide inside it on the GPU.
  const areaMask = area
    ? `url("data:image/svg+xml,${encodeURIComponent(
        `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${W} ${H}' preserveAspectRatio='none'><path d='${area}'/></svg>`,
      )}")`
    : undefined;
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  const dayLabel = (iso: string, style: "short" | "long") => {
    const [yy, mm, dd] = iso.split("-").map(Number);
    return formatDate(new Date(yy, mm - 1, dd), lang, { weekday: style });
  };

  const tipIndex = hover ?? (todayIsLast ? todayIndex : null);
  const tipValue = tipIndex != null ? values[tipIndex] : null;
  // The chart stretches to its box, so viewBox units map straight to percentages.
  const tipLeft = tipIndex != null ? `${(x(tipIndex) / W) * 100}%` : "0";
  const tipTop = tipIndex != null && tipValue != null ? `${(y(tipValue) / H) * 100}%` : "0";

  const pick = (clientX: number) => {
    const el = chartRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = ((clientX - rect.left) / rect.width) * W;
    let best = 0;
    for (let i = 0; i < values.length; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    setHover(values[best] == null ? null : best);
  };

  return (
    <section className="hb-card hb-week ink-enter" style={{ "--i": 2 } as CSSProperties}>
      <span className="hb-sweep" aria-hidden />
      <CardHead
        icon={<BarChart3 className="h-4 w-4" strokeWidth={2.2} />}
        title={t("home.weekly_review.label")}
        aside={
          <Link href="/analytics" className="hb-head__link" onClick={tapFeedback}>
            {t("home.v2.details")}
            <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden />
          </Link>
        }
      />
      <div className="hb-week__sum">
        {average != null ? (
          <>
            <span className="hb-num">{int(average)}</span>
            <span className="hb-week__unit">{t("home.v2.week_avg")}</span>
          </>
        ) : (
          <span className="hb-week__unit">{t("analytics.no_trend")}</span>
        )}
        {onGoal > 0 ? (
          <span className="hb-chip hb-chip--good">
            <i aria-hidden />
            {t("home.v2.days_on_goal", { count: onGoal })}
          </span>
        ) : null}
      </div>
      <div
        ref={chartRef}
        className="hb-chart"
        onPointerMove={(e) => pick(e.clientX)}
        onPointerDown={(e) => pick(e.clientX)}
        onPointerLeave={() => setHover(null)}
      >
        {/* Layers, back to front. Whatever moves is its own GPU layer (bars,
            line wipe, sheen, travelling light, pulse); the SVGs never animate
            inside, so nothing repaints while the chart plays. */}
        <svg className="hb-chart__layer" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden focusable="false">
          {[0.33, 0.66].map((f) => (
            <line key={f} className="hb-chart__grid" x1="0" x2={W} y1={TOP + (BOT - TOP) * f} y2={TOP + (BOT - TOP) * f} />
          ))}
          {values.map((v, i) =>
            v == null ? <rect key={i} x={x(i) - 8} y={BOT - 6} width="16" height="6" rx="3" className="hb-chart__stub" /> : null,
          )}
        </svg>
        {values.map((v, i) =>
          v == null ? null : (
            <span
              key={i}
              className="hb-chart__bar"
              data-today={i === todayIndex || undefined}
              style={
                {
                  "--i": i,
                  left: pct(x(i) - 8, W),
                  width: pct(16, W),
                  top: pct(y(v), H),
                  height: pct(Math.max(BOT - y(v), 2), H),
                } as CSSProperties
              }
            />
          ),
        )}
        {goalY != null ? (
          <svg className="hb-chart__layer" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden focusable="false">
            <line className="hb-chart__goal" x1="0" x2={W - 34} y1={goalY} y2={goalY} />
            <text className="hb-chart__goal-tag" x={W} y={goalY + 3} textAnchor="end">
              {t("home.goal")}
            </text>
          </svg>
        ) : null}
        {area ? (
          <>
            <svg className="hb-chart__layer hb-chart__area" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden focusable="false">
              <defs>
                <linearGradient id="hb-area" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#a98bff" stopOpacity="0.26" />
                  <stop offset="1" stopColor="#a98bff" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d={area} fill="url(#hb-area)" />
            </svg>
            <span className="hb-chart__sheen-box" style={{ WebkitMaskImage: areaMask, maskImage: areaMask }} aria-hidden>
              <span className="hb-chart__sheen" />
            </span>
          </>
        ) : null}
        {line ? (
          <span className="hb-chart__wipe" aria-hidden>
            <span className="hb-chart__wipe-in">
              <svg className="hb-chart__layer" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" focusable="false">
                <defs>
                  <linearGradient id="hb-line" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0" stopColor="#7c6cff" />
                    <stop offset="0.7" stopColor="#b9a0ff" />
                    <stop offset="1" stopColor="#e3d8ff" />
                  </linearGradient>
                </defs>
                <path className="hb-chart__line" d={line} stroke="url(#hb-line)" />
              </svg>
            </span>
          </span>
        ) : null}
        {flowPath ? <span className="hb-chart__flow" style={{ offsetPath: `path("${flowPath}")` }} aria-hidden /> : null}
        {todayIsLast ? (
          <span className="hb-chart__pin-halo" style={{ left: pct(last.px, W), top: pct(last.py, H) }} aria-hidden />
        ) : null}
        <svg className="hb-chart__layer" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden focusable="false">
          {todayLine ? <path className="hb-chart__today" d={todayLine} /> : null}
          {todayIsLast ? <circle className="hb-chart__pin" cx={last.px} cy={last.py} r="5" /> : null}
          {hover != null && values[hover] != null && hover !== todayIndex ? (
            <>
              <line className="hb-chart__cursor" x1={x(hover)} x2={x(hover)} y1={TOP} y2={BOT} />
              <circle cx={x(hover)} cy={y(values[hover] as number)} r="3.5" fill="#f4f2fa" />
            </>
          ) : null}
          {values.map((v, i) =>
            v != null && i !== todayIndex && goal > 0 && Math.abs(v - goal) <= goal * ON_GOAL_BAND ? (
              <circle key={`hit-${i}`} className="hb-chart__hit" cx={x(i)} cy={BOT + 9} r="2" />
            ) : null,
          )}
          {days.map((d, i) => (
            <text
              key={d.date}
              className="hb-chart__day"
              data-today={i === todayIndex || undefined}
              x={x(i)}
              y={H - 2}
              textAnchor="middle"
            >
              {dayLabel(d.date, "short")}
            </text>
          ))}
        </svg>
        {tipIndex != null && tipValue != null ? (
          <p
            className="hb-chart__tip"
            style={
              {
                left: tipLeft,
                top: tipTop,
                // Near an edge the bubble leans inward so the card never cuts it off.
                "--tip-x": tipIndex === 0 ? "-12%" : tipIndex >= days.length - 2 ? "-88%" : "-50%",
              } as CSSProperties
            }
          >
            <span className="hb-num hb-num--small">{int(tipValue)}</span> kcal
            <small>
              {tipIndex === todayIndex
                ? t("home.v2.today_running")
                : `${dayLabel(days[tipIndex].date, "short")} · ${t("home.v2.goal_share", {
                    pct: goal > 0 ? Math.round((tipValue / goal) * 100) : 0,
                  })}`}
            </small>
          </p>
        ) : null}
      </div>
    </section>
  );
}

/* ------------------------------------------------------- body and coach */

type BodyRow = { key: string; label: string; value: ReactNode; share?: number | null };

export function BodyCard({
  weightKg,
  weightChangeKg,
  primaryGoal,
  steps,
  water,
  workouts,
}: {
  weightKg: number | null;
  weightChangeKg: number | null;
  primaryGoal?: PrimaryGoal | null;
  steps: number | null;
  water: { liters: number; goal: number } | null;
  workouts: { done: number; target: number } | null;
}) {
  const { t, lang, unit } = useLang();
  const imperial = unit === "imperial";
  const factor = imperial ? LB_PER_KG : 1;
  const unitLabel = imperial ? "lb" : "kg";
  const one = (n: number) => formatNumber(n, lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const change = weightChangeKg == null ? null : weightChangeKg * factor;
  const rows: BodyRow[] = [
    {
      key: "weight",
      label: t("analytics.weight"),
      value:
        weightKg == null ? (
          <span className="hb-body__empty">—</span>
        ) : (
          <>
            <span className="hb-num">{one(weightKg * factor)}</span>
            <small>{unitLabel}</small>
            {change != null ? (
              <span
                className="hb-delta"
                data-tone={change === 0 ? "flat" : weightTrendTone(change, primaryGoal).replace("muted", "flat")}
              >
                {change === 0 ? "±0" : `${change > 0 ? "+" : "−"}${one(Math.abs(change))}`}
              </span>
            ) : null}
          </>
        ),
    },
    {
      key: "steps",
      label: t("analytics.steps"),
      value: steps == null ? <span className="hb-body__empty">—</span> : <span className="hb-num">{formatNumber(steps, lang)}</span>,
    },
    {
      key: "water",
      label: t("analytics.water"),
      value: water ? (
        <>
          <span className="hb-num">{one(water.liters)}</span>
          <small>/{one(water.goal)} L</small>
        </>
      ) : (
        <span className="hb-body__empty">—</span>
      ),
      share: water && water.goal > 0 ? water.liters / water.goal : null,
    },
    {
      key: "workouts",
      label: t("analytics.workouts_week"),
      value: workouts ? (
        <>
          <span className="hb-num">{workouts.done}</span>
          <small>/{workouts.target}</small>
        </>
      ) : (
        <span className="hb-body__empty">—</span>
      ),
      share: workouts && workouts.target > 0 ? workouts.done / workouts.target : null,
    },
  ];
  return (
    <section className="hb-card hb-body ink-enter" style={{ "--i": 3 } as CSSProperties}>
      <span className="hb-sweep" aria-hidden />
      <CardHead
        icon={<PersonStanding className="h-4 w-4" strokeWidth={2.2} />}
        title={t("analytics.weekly_score.body")}
        tint="var(--coach-leo)"
        aside={
          <Link href="/analytics" className="hb-head__link" onClick={tapFeedback} aria-label={t("home.v2.details")}>
            <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden />
          </Link>
        }
      />
      <dl className="hb-body__list">
        {rows.map((row, i) => (
          <div key={row.key} className="hb-body__row" style={{ "--k": i } as CSSProperties}>
            <dt>{row.label}</dt>
            <dd>{row.value}</dd>
            {row.share != null ? (
              <span className="hb-body__bar" aria-hidden>
                <b style={{ width: `${Math.min(row.share, 1) * 100}%` }} />
              </span>
            ) : null}
          </div>
        ))}
      </dl>
    </section>
  );
}

export function CoachCard({ text }: { text: string }) {
  const { t } = useLang();
  const maya = CONTACTS.maya;
  return (
    <section className="hb-card hb-coach ink-enter" style={{ "--i": 4 } as CSSProperties}>
      <span className="hb-sweep" aria-hidden />
      <svg className="hb-coach__leaf" viewBox="0 0 24 24" aria-hidden focusable="false">
        <path d="M20 3C9 3 4 9 4 15c0 2 .6 3.8 1.7 5.2C7 13 11 9 16 7c-4 3-7.5 7-9 13.5C8.4 21.5 10 22 12 22c6 0 9-6 8-19z" />
      </svg>
      <div className="hb-coach__who">
        <span className="hb-coach__face">
          <PremiumImage src={publicAssetUrl(maya.avatar)} alt="" width={40} height={40} sizes="40px" className="hb-coach__img" />
        </span>
        <div>
          <p className="hb-coach__name">{maya.name}</p>
          <p className="hb-coach__role">{t(maya.roleKey)}</p>
        </div>
      </div>
      <p className="hb-coach__text">{text}</p>
      <Link href="/chat/maya" className="hb-coach__cta ink-press" onClick={tapFeedback}>
        {t("home.v2.message")}
        <ChevronRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
      </Link>
    </section>
  );
}
