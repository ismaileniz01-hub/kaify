"use client";

import { useEffect, useMemo, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { Droplet, Flame, Footprints, Scale } from "lucide-react";
import { useTweenedNumber } from "@/components/app-ui/Figure";
import { smoothPath } from "@/lib/analytics/smooth-path";
import { formatDate, formatNumber } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import { useOnScreen, type ScreenState } from "./use-on-screen";

/** One example member, labelled as an example on the page. */
const WEEK = [1480, 1910, 1700, 2180, 1820, 2050, 1760];
const MONTH = [
  1690, 1820, 1560, 1930, 2090, 1750, 1640, 1880, 2010, 1720, 1590, 1840, 2160, 1910, 1680, 1770, 1950, 2070, 1610, 1830,
  1980, 1740, 1890, ...WEEK,
];
const GOAL = 1950;
const TOP = 2500;
const STEPS = [6200, 8400, 7100, 9800, 8900, 11200, 10400];
const STEP_GOAL = 8000;
const STEP_TOP = 12000;
const WATER = { drunk: 1.9, goal: 2.5 };
const WEIGHT = [66.2, 65.9, 66, 65.4, 65.2, 64.9, 64.8, 64.4];

/** Monday of the example week, only to print weekday names. */
const day = (i: number) => new Date(2026, 10, 2 + i, 12);

const RANGES = { week: WEEK, month: MONTH } as const;
type Range = keyof typeof RANGES;

/** The week draws, then the chart moves on to the month by itself, once. */
const DRAW_MS = 1700;
const NEXT_RANGE_MS = 5200;

function Count({ value, state, format }: { value: number; state: ScreenState; format: (n: number) => string }) {
  const shown = useTweenedNumber(state === "wait" ? null : value);
  return <>{format(shown ?? 0)}</>;
}

function CaloriesChart({ state }: { state: ScreenState }) {
  const { t, lang } = useLang();
  const [range, setRange] = useState<Range>("week");
  const [touched, setTouched] = useState(false);
  const values = RANGES[range];
  const last = values.length - 1;
  const [at, setAt] = useState(last);

  const points = useMemo(
    () => values.map((value, i) => ({ x: (i / last) * 100, y: 100 - (value / TOP) * 100 })),
    [values, last],
  );
  const line = useMemo(() => smoothPath(points), [points]);
  const total = values.reduce((sum, value) => sum + value, 0);
  const whole = (n: number) => formatNumber(Math.round(n), lang);

  // The marker rides along the line while it is drawn.
  useEffect(() => {
    if (state !== "play") {
      setAt(state === "wait" ? 0 : last);
      return;
    }
    const started = performance.now();
    setAt(0);
    const timer = window.setInterval(() => {
      // Always heading for the next point, so it stays on the tip of the line.
      const i = Math.min(last, 1 + Math.floor(((performance.now() - started) / DRAW_MS) * last));
      setAt(i);
      if (i >= last) window.clearInterval(timer);
    }, 40);
    return () => window.clearInterval(timer);
  }, [state, last]);

  useEffect(() => {
    if (state === "wait" && !touched) setRange("week");
    if (state !== "play" || touched || range !== "week") return;
    const timer = window.setTimeout(() => setRange("month"), NEXT_RANGE_MS);
    return () => window.clearTimeout(timer);
  }, [state, touched, range]);

  const onPointer = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    setTouched(true);
    setAt(Math.min(last, Math.max(0, Math.round(((event.clientX - box.left) / box.width) * last))));
  };

  const ticks = range === "week" ? values.map((_, i) => i) : [0, 7, 14, 21, 29];
  const title = t("analytics.calories");

  return (
    <article className="home-stat home-stat--main" style={{ "--c": "#9d7bff", "--i": 0 } as CSSProperties}>
      <header className="home-stat-top">
        <StatTitle icon={<Flame />}>{title}</StatTitle>
        <div className="home-stat-tabs" role="group" aria-label={title}>
          {(Object.keys(RANGES) as Range[]).map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === range}
              onClick={() => {
                setTouched(true);
                setRange(id);
              }}
            >
              {t(`analytics.range.${id}`)}
            </button>
          ))}
        </div>
      </header>
      <p className="home-stat-figure home-stat-figure--xl">
        <Count value={total} state={state} format={whole} /> <small>kcal</small>
      </p>

      <div className="home-area" role="img" aria-label={`${title}, ${t(`analytics.range.${range}`)}: ${whole(total)} kcal`}>
        <div
          className="home-area-plot"
          style={{ "--step": `${DRAW_MS / last}ms` } as CSSProperties}
          onPointerDown={onPointer} onPointerMove={onPointer}
        >
          {[0, 1000, 2000].map((value) => (
            <span key={value} className="home-area-grid" style={{ top: `${100 - (value / TOP) * 100}%` }}>
              <i>{whole(value)}</i>
            </span>
          ))}
          <span className="home-area-goal" style={{ top: `${100 - (GOAL / TOP) * 100}%` }} />
          <svg key={range} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            <defs>
              <linearGradient id="home-area-fill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="#8b6cf0" stopOpacity="0.55" />
                <stop offset="1" stopColor="#8b6cf0" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={`${line} L 100 100 L 0 100 Z`} fill="url(#home-area-fill)" />
            <path className="home-area-line" d={line} />
          </svg>
          <span className="home-area-pin" style={{ left: `${points[Math.min(at, last)].x}%`, top: `${points[Math.min(at, last)].y}%` }}>
            <b data-edge={at < last * 0.12 ? "start" : at > last * 0.88 ? "end" : undefined}>
              {whole(values[Math.min(at, last)])} kcal
            </b>
          </span>
        </div>
        <div className="home-area-days" aria-hidden>
          {ticks.map((i) => (
            <span key={i} data-on={i === at} style={{ left: `${(i / last) * 100}%` }}>
              {range === "week" ? formatDate(day(i), lang, { weekday: "short" }).replace(/\.$/, "") : i + 1}
            </span>
          ))}
        </div>
      </div>
      <p className="home-stat-goal">
        {t("home.goal")}: {whole(GOAL)} kcal
      </p>
    </article>
  );
}

function StatTitle({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <h3 className="home-stat-title">
      <span aria-hidden>{icon}</span>
      {children}
    </h3>
  );
}

function StepsCard({ state }: { state: ScreenState }) {
  const { t, lang } = useLang();
  const whole = (n: number) => formatNumber(Math.round(n), lang);
  return (
    <article className="home-stat home-stat--steps" style={{ "--c": "#3ddc97", "--i": 1 } as CSSProperties}>
      <StatTitle icon={<Footprints />}>{t("analytics.steps")}</StatTitle>
      <p className="home-stat-figure">
        <Count value={STEPS[STEPS.length - 1]} state={state} format={whole} /> <small>/ {whole(STEP_GOAL)}</small>
      </p>
      <div className="home-bars" aria-hidden>
        <span className="home-bars-goal" style={{ bottom: `${(STEP_GOAL / STEP_TOP) * 100}%` }} />
        {STEPS.map((value, i) => (
          <span
            key={i}
            className="home-bar"
            data-now={i === STEPS.length - 1}
            style={{ height: `${(value / STEP_TOP) * 100}%`, "--n": i } as CSSProperties}
          />
        ))}
      </div>
    </article>
  );
}

function WaterCard({ state }: { state: ScreenState }) {
  const { t, lang } = useLang();
  const litres = (n: number) => formatNumber(n, lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return (
    <article className="home-stat home-stat--water" style={{ "--c": "#5aa9ff", "--i": 2 } as CSSProperties}>
      <div className="home-water" style={{ "--fill": WATER.drunk / WATER.goal } as CSSProperties} aria-hidden>
        <svg viewBox="0 0 200 20" preserveAspectRatio="none">
          <path d="M0 10 Q 25 0 50 10 T 100 10 T 150 10 T 200 10 V 20 H 0 Z" />
        </svg>
      </div>
      <StatTitle icon={<Droplet />}>{t("analytics.water")}</StatTitle>
      <p className="home-stat-figure">
        <Count value={WATER.drunk} state={state} format={litres} /> <small>/ {litres(WATER.goal)} L</small>
      </p>
    </article>
  );
}

function WeightCard({ state }: { state: ScreenState }) {
  const { t, lang } = useLang();
  const one = (n: number) => formatNumber(n, lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const now = WEIGHT[WEIGHT.length - 1];
  const points = WEIGHT.map((kg, i) => ({ x: (i / (WEIGHT.length - 1)) * 100, y: ((66.4 - kg) / 2.2) * 100 }));
  const end = points[points.length - 1];
  return (
    <article className="home-stat home-stat--weight" style={{ "--c": "#ffc861", "--i": 3 } as CSSProperties}>
      <StatTitle icon={<Scale />}>{t("analytics.weight")}</StatTitle>
      <p className="home-stat-figure">
        <Count value={now} state={state} format={one} /> <small>kg</small>
      </p>
      <div className="home-trend" aria-hidden>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <path className="home-area-line" d={smoothPath(points)} />
        </svg>
        <span className="home-trend-dot" style={{ left: `${end.x}%`, top: `${end.y}%` }} />
      </div>
    </article>
  );
}

/** What the analytics page of the app shows, drawn live with example numbers. */
export function LandingAnalytics() {
  const { t } = useLang();
  const { ref, state } = useOnScreen<HTMLDivElement>(0.3);

  return (
    <section id="analytics" className="home-section home-analytics" aria-labelledby="home-analytics-title">
      <div className="landing-container">
        <header className="home-head" data-reveal>
          <p className="landing-label">{t("landing.about.pillar.analytics.title")}</p>
          <h2 id="home-analytics-title" className="landing-display home-h2">
            {t("landing.analytics.headline")}{" "}
            <span className="home-h2-soft">{t("landing.analytics.headline_accent")}</span>
          </h2>
          <p className="landing-lead">{t("landing.analytics.description")}</p>
        </header>

        <div ref={ref} className="home-stats" data-state={state}>
          <CaloriesChart state={state} />
          <StepsCard state={state} />
          <WaterCard state={state} />
          <WeightCard state={state} />
        </div>
        <p className="home-demo-note">{t("landing.analytics.example")}</p>
      </div>
    </section>
  );
}
