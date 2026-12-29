"use client";

import Image from "next/image";
import { useEffect, useMemo, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { Droplet, Flame, Footprints, Scale, ScanLine, Utensils } from "lucide-react";
import { stripTrendArrow } from "@/components/analytics/board/trend";
import { useTweenedNumber } from "@/components/app-ui/Figure";
import { smoothPath } from "@/lib/analytics/smooth-path";
import { formatDate, formatNumber } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import { publicAssetUrl } from "@/lib/public-asset-url";
import { COACH_ROSTER, type CoachId } from "./coach-roster";
import { useOnScreen, type ScreenState } from "./use-on-screen";

/**
 * One example member, labelled as an example on the page. The numbers agree
 * with each other: the macros add up to the calories, the averages to the days.
 */
const GOAL = 1950;
const TOP = 2500;
const WEEK = [1480, 1910, 1700, 2180, 1820, 2050, 1760];
const MONTH = [
  1690, 1820, 1560, 1930, 2090, 1750, 1640, 1880, 2010, 1720, 1590, 1840, 2160, 1910, 1680, 1770, 1950, 2070, 1610, 1830,
  1980, 1740, 1890, ...WEEK,
];
const RANGES = {
  week: { days: WEEK, change: -4, compare: "analytics.vs_week", macros: { protein: 826, carbs: 1330, fat: 475 } },
  month: { days: MONTH, change: -2, compare: "analytics.vs_month", macros: { protein: 3530, carbs: 5650, fat: 2032 } },
} as const;
type Range = keyof typeof RANGES;

/** Grams a day and energy per gram, in the colours the app uses. */
const MACROS = [
  { key: "protein", goal: 130, kcal: 4, color: "#ff6b8a" },
  { key: "carbs", goal: 200, kcal: 4, color: "#ffc861" },
  { key: "fat", goal: 70, kcal: 9, color: "#5aa9ff" },
] as const;

/** Leo's eight muscle groups, scored out of 100. */
const MUSCLES = [
  { key: "shoulders", before: 66, now: 68 },
  { key: "chests", before: 70, now: 72 },
  { key: "biceps", before: 69, now: 70 },
  { key: "core", before: 60, now: 61 },
  { key: "upper_legs", before: 73, now: 74 },
  { key: "calves", before: 57, now: 58 },
  { key: "triceps", before: 65, now: 66 },
  { key: "back", before: 72, now: 78 },
] as const;

const STEPS = [6200, 8400, 7100, 9800, 8900, 11200, 10400];
const STEP_GOAL = 8000;
const STEP_TOP = 12000;
const WATER = { drunk: 1.9, goal: 2.5 };
const WEIGHT = [66.2, 65.9, 66, 65.4, 65.2, 64.9, 64.8, 64.4];

/** Monday of the example week, only to print weekday names. */
const day = (i: number) => new Date(2026, 10, 2 + i, 12);
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
const average = (values: readonly number[]) => sum(values) / values.length;

/** The week draws, then the board moves on to the month by itself, once. */
const DRAW_MS = 1700;
const NEXT_RANGE_MS = 6500;

function useNumbers() {
  const { lang } = useLang();
  return {
    whole: (n: number) => formatNumber(Math.round(n), lang),
    one: (n: number) => formatNumber(n, lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
    signed: (n: number, digits = 0) =>
      formatNumber(n, lang, { minimumFractionDigits: digits, maximumFractionDigits: digits, signDisplay: "always" }),
  };
}

function Count({ value, state, format }: { value: number; state: ScreenState; format: (n: number) => string }) {
  const shown = useTweenedNumber(state === "wait" ? null : value);
  return <>{format(shown ?? 0)}</>;
}

function Card({
  id,
  color,
  order,
  icon,
  title,
  aside,
  children,
}: {
  id: string;
  color: string;
  order: number;
  icon: ReactNode;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <article className={`home-stat home-stat--${id}`} style={{ "--c": color, "--i": order } as CSSProperties}>
      <header className="home-stat-top">
        <h3 className="home-stat-title">
          <span aria-hidden>{icon}</span>
          {title}
        </h3>
        {aside}
      </header>
      {children}
    </article>
  );
}

/** What the coach reads in the numbers above it. */
function CoachSays({ id, children }: { id: CoachId; children: ReactNode }) {
  const coach = COACH_ROSTER.find((entry) => entry.id === id)!;
  return (
    <p className="home-stat-say" style={{ "--coach": coach.color } as CSSProperties}>
      <span className="home-face" aria-hidden>
        <Image
          src={publicAssetUrl(coach.face)}
          alt=""
          width={96}
          height={96}
          data-cropped={coach.faceIsCropped}
          style={{ objectPosition: coach.facePosition }}
        />
      </span>
      <span>
        <b>{coach.name}</b> {children}
      </span>
    </p>
  );
}

function CaloriesCard({ state, range, onRange }: { state: ScreenState; range: Range; onRange: (range: Range) => void }) {
  const { t, lang } = useLang();
  const { whole } = useNumbers();
  const { days, change, compare } = RANGES[range];
  const last = days.length - 1;
  const [at, setAt] = useState<number>(last);
  const spot = Math.min(at, last);

  const points = useMemo(
    () => days.map((value, i) => ({ x: (i / (days.length - 1)) * 100, y: 100 - (value / TOP) * 100 })),
    [days],
  );
  const line = useMemo(() => smoothPath(points), [points]);

  // The marker rides on the tip of the line while it is drawn.
  useEffect(() => {
    if (state !== "play") {
      setAt(state === "wait" ? 0 : last);
      return;
    }
    const started = performance.now();
    setAt(0);
    const timer = window.setInterval(() => {
      const i = Math.min(last, 1 + Math.floor(((performance.now() - started) / DRAW_MS) * last));
      setAt(i);
      if (i >= last) window.clearInterval(timer);
    }, 40);
    return () => window.clearInterval(timer);
  }, [state, last]);

  const onPointer = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    onRange(range);
    setAt(Math.min(last, Math.max(0, Math.round(((event.clientX - box.left) / box.width) * last))));
  };

  const ticks = range === "week" ? days.map((_, i) => i) : [0, 7, 14, 21, 29];
  const title = t("analytics.calories");
  const total = sum(days);

  return (
    <Card
      id="main"
      color="#9d7bff"
      order={0}
      icon={<Flame />}
      title={title}
      aside={
        <div className="home-stat-tabs" role="group" aria-label={title}>
          {(Object.keys(RANGES) as Range[]).map((id) => (
            <button key={id} type="button" aria-pressed={id === range} onClick={() => onRange(id)}>
              {t(`analytics.range.${id}`)}
            </button>
          ))}
        </div>
      }
    >
      <div className="home-stat-lead">
        <p className="home-stat-figure home-stat-figure--xl">
          <Count value={total} state={state} format={whole} /> <small>kcal</small>
        </p>
        <ul className="home-stat-chips">
          <li>
            {t("analytics.avg_steps")} <b>{whole(average(days))} kcal</b>
          </li>
          <li>
            <b>{change < 0 ? "↓" : "↑"}</b> {stripTrendArrow(t(compare, { percent: Math.abs(change) }))}
          </li>
          <li>{t("analytics.weekly_energy.logged_days", { logged: days.length, elapsed: days.length })}</li>
        </ul>
      </div>

      <div className="home-area" role="img" aria-label={`${title}, ${t(`analytics.range.${range}`)}: ${whole(total)} kcal`}>
        <div
          className="home-area-plot"
          style={{ "--step": `${DRAW_MS / last}ms` } as CSSProperties}
          onPointerDown={onPointer}
          onPointerMove={onPointer}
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
                <stop offset="0" stopColor="#8b6cf0" stopOpacity="0.6" />
                <stop offset="1" stopColor="#8b6cf0" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="home-area-stroke" x1="0" x2="1" y1="0" y2="0">
                <stop offset="0" stopColor="#7a48ee" />
                <stop offset="1" stopColor="#c9b4ff" />
              </linearGradient>
            </defs>
            <path d={`${line} L 100 100 L 0 100 Z`} fill="url(#home-area-fill)" />
            <path className="home-area-line" d={line} style={{ stroke: "url(#home-area-stroke)" }} />
          </svg>
          {range === "week"
            ? points.map((point, i) => (
                <span
                  key={i}
                  className="home-area-dot"
                  data-on={i <= spot}
                  style={{ left: `${point.x}%`, top: `${point.y}%` }}
                />
              ))
            : null}
          <span className="home-area-pin" style={{ left: `${points[spot].x}%`, top: `${points[spot].y}%` }}>
            <b data-edge={spot < last * 0.12 ? "start" : spot > last * 0.88 ? "end" : undefined}>{whole(days[spot])} kcal</b>
          </span>
        </div>
        <div className="home-area-days" aria-hidden>
          {ticks.map((i) => (
            <span key={i} data-on={i === spot} style={{ left: `${(i / last) * 100}%` }}>
              {range === "week" ? formatDate(day(i), lang, { weekday: "short" }).replace(/\.$/, "") : i + 1}
            </span>
          ))}
        </div>
      </div>
      <p className="home-stat-goal">
        {t("home.goal")}: {whole(GOAL)} kcal
      </p>
      <CoachSays id="maya">
        {range === "week"
          ? t("landing.analytics.say_maya", { over: whole(Math.max(...WEEK) - GOAL) })
          : t("landing.analytics.say_maya_month", { average: whole(average(MONTH)) })}
      </CoachSays>
    </Card>
  );
}

function FoodCard({ state, range }: { state: ScreenState; range: Range }) {
  const { t } = useLang();
  const { whole } = useNumbers();
  const { days, macros } = RANGES[range];
  const energy = MACROS.map((macro) => macros[macro.key] * macro.kcal);
  const total = sum(energy);
  return (
    <Card id="food" color="#ff6b8a" order={1} icon={<Utensils />} title={t("analytics.weekly_score.food")}>
      <div className="home-donut">
        <svg viewBox="0 0 36 36" aria-hidden>
          {MACROS.map((macro, i) => {
            const share = (energy[i] / total) * 100;
            return (
              <circle
                key={macro.key}
                cx="18"
                cy="18"
                r="15.9155"
                stroke={macro.color}
                strokeDasharray={`${share - 3} 100`}
                strokeDashoffset={-(sum(energy.slice(0, i)) / total) * 100 - 1.5}
              />
            );
          })}
        </svg>
        <p>
          <b>
            <Count value={average(days)} state={state} format={whole} />
          </b>
          <span>kcal / {t("pricing.unit.day")}</span>
        </p>
      </div>
      <ul className="home-macros">
        {MACROS.map((macro) => {
          const goal = macro.goal * days.length;
          return (
            <li key={macro.key} style={{ "--m": macro.color, "--share": Math.min(1, macros[macro.key] / goal) } as CSSProperties}>
              <span>{t(`analytics.${macro.key}`)}</span>
              <b>
                <Count value={macros[macro.key]} state={state} format={whole} /> <small>/ {whole(goal)} g</small>
              </b>
              <i aria-hidden />
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

const CENTER = { x: 150, y: 112 };
const RADIUS = 80;
function radarPoint(index: number, value: number) {
  const angle = (index / MUSCLES.length) * Math.PI * 2 - Math.PI / 2;
  const r = (value / 100) * RADIUS;
  return { x: +(CENTER.x + Math.cos(angle) * r).toFixed(2), y: +(CENTER.y + Math.sin(angle) * r).toFixed(2) };
}
const radarShape = (values: readonly number[]) =>
  values.map((value, i) => radarPoint(i, value)).map(({ x, y }) => `${x},${y}`).join(" ");
const BEST = MUSCLES.reduce((best, muscle) => (muscle.now - muscle.before > best.now - best.before ? muscle : best));

function MusclesCard({ state }: { state: ScreenState }) {
  const { t } = useLang();
  const { whole, signed } = useNumbers();
  const now = Math.round(average(MUSCLES.map((muscle) => muscle.now)));
  const before = Math.round(average(MUSCLES.map((muscle) => muscle.before)));
  return (
    <Card
      id="muscles"
      color="#5aa9ff"
      order={2}
      icon={<ScanLine />}
      title={t("analysis.score")}
      aside={
        <p className="home-radar-legend" aria-hidden>
          <span data-line="before">{t("landing.analytics.before")}</span>
          <span data-line="now">{t("landing.analytics.now")}</span>
        </p>
      }
    >
      <p className="home-stat-figure">
        <Count value={now} state={state} format={whole} /> <small>/ 100</small> <em>{signed(now - before)}</em>
      </p>
      <svg
        className="home-radar"
        viewBox="0 0 300 224"
        role="img"
        aria-label={MUSCLES.map((muscle) => `${t(`analysis.${muscle.key}`)} ${muscle.now}`).join(", ")}
      >
        {[25, 50, 75, 100].map((ring) => (
          <polygon key={ring} className="home-radar-ring" points={radarShape(MUSCLES.map(() => ring))} />
        ))}
        {MUSCLES.map((muscle, i) => {
          const end = radarPoint(i, 100);
          return <line key={muscle.key} className="home-radar-ring" x1={CENTER.x} y1={CENTER.y} x2={end.x} y2={end.y} />;
        })}
        <polygon className="home-radar-shape home-radar-shape--before" points={radarShape(MUSCLES.map((m) => m.before))} />
        <polygon className="home-radar-shape home-radar-shape--now" points={radarShape(MUSCLES.map((m) => m.now))} />
        {MUSCLES.map((muscle, i) => {
          const dot = radarPoint(i, muscle.now);
          const label = radarPoint(i, 117);
          const side = label.x - CENTER.x;
          return (
            <g key={muscle.key} className="home-radar-mark" data-best={muscle === BEST} style={{ "--n": i } as CSSProperties}>
              <circle cx={dot.x} cy={dot.y} r={muscle === BEST ? 4.5 : 3} />
              <text x={label.x} y={label.y + 4} textAnchor={side > 9 ? "start" : side < -9 ? "end" : "middle"}>
                {t(`analysis.${muscle.key}`)} <tspan>{muscle.now}</tspan>
              </text>
            </g>
          );
        })}
      </svg>
      <CoachSays id="leo">
        {t("landing.analytics.say_leo", { muscle: t(`analysis.${BEST.key}`), points: signed(BEST.now - BEST.before) })}
      </CoachSays>
    </Card>
  );
}

function StepsCard({ state }: { state: ScreenState }) {
  const { t, lang } = useLang();
  const { whole } = useNumbers();
  return (
    <Card id="steps" color="#3ddc97" order={3} icon={<Footprints />} title={t("analytics.steps")}>
      <p className="home-stat-figure">
        <Count value={STEPS[STEPS.length - 1]} state={state} format={whole} /> <small>/ {whole(STEP_GOAL)}</small>
      </p>
      <ul className="home-stat-chips">
        <li>
          {t("analytics.avg_steps")} <b>{whole(average(STEPS))}</b>
        </li>
        <li data-good>
          <b>↑</b> {stripTrendArrow(t("analytics.vs_week", { percent: 12 }))}
        </li>
      </ul>
      <div className="home-bars" aria-hidden>
        <span className="home-bars-goal" style={{ bottom: `${(STEP_GOAL / STEP_TOP) * 100}%` }} />
        {STEPS.map((value, i) => (
          <span
            key={i}
            className="home-bar"
            data-reached={value >= STEP_GOAL}
            data-now={i === STEPS.length - 1}
            style={{ height: `${(value / STEP_TOP) * 100}%`, "--n": i } as CSSProperties}
          />
        ))}
      </div>
      <div className="home-bars-days" aria-hidden>
        {STEPS.map((_, i) => (
          <span key={i}>{formatDate(day(i), lang, { weekday: "narrow" })}</span>
        ))}
      </div>
    </Card>
  );
}

function WaterCard({ state }: { state: ScreenState }) {
  const { t } = useLang();
  const { one } = useNumbers();
  return (
    <article className="home-stat home-stat--water" style={{ "--c": "#5aa9ff", "--i": 4 } as CSSProperties}>
      <div className="home-water" style={{ "--fill": WATER.drunk / WATER.goal } as CSSProperties} aria-hidden>
        <svg viewBox="0 0 200 20" preserveAspectRatio="none">
          <path d="M0 10 Q 25 0 50 10 T 100 10 T 150 10 T 200 10 V 20 H 0 Z" />
        </svg>
      </div>
      <h3 className="home-stat-title">
        <span aria-hidden>
          <Droplet />
        </span>
        {t("analytics.water")}
      </h3>
      <p className="home-stat-figure">
        <Count value={WATER.drunk} state={state} format={one} /> <small>/ {one(WATER.goal)} L</small>
      </p>
    </article>
  );
}

function WeightCard({ state }: { state: ScreenState }) {
  const { t } = useLang();
  const { one, signed } = useNumbers();
  const now = WEIGHT[WEIGHT.length - 1];
  const points = WEIGHT.map((kg, i) => ({ x: (i / (WEIGHT.length - 1)) * 100, y: ((66.4 - kg) / 2.2) * 100 }));
  const line = smoothPath(points);
  const end = points[points.length - 1];
  return (
    <Card id="weight" color="#ffc861" order={5} icon={<Scale />} title={t("analytics.weight")}>
      <p className="home-stat-figure">
        <Count value={now} state={state} format={one} /> <small>kg</small> <em>{signed(now - WEIGHT[0], 1)}</em>
      </p>
      <div className="home-trend" aria-hidden>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <defs>
            <linearGradient id="home-trend-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#ffc861" stopOpacity="0.3" />
              <stop offset="1" stopColor="#ffc861" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`${line} L 100 120 L 0 120 Z`} fill="url(#home-trend-fill)" />
          <path className="home-area-line" d={line} />
        </svg>
        <span className="home-trend-dot" style={{ left: `${end.x}%`, top: `${end.y}%` }} />
      </div>
    </Card>
  );
}

/** What the analytics page of the app and Leo's scores show, drawn live with example numbers. */
export function LandingAnalytics() {
  const { t } = useLang();
  const { ref, state } = useOnScreen<HTMLDivElement>(0.22);
  const [range, setRange] = useState<Range>("week");
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (touched) return;
    if (state === "wait") setRange("week");
    if (state !== "play" || range !== "week") return;
    const timer = window.setTimeout(() => setRange("month"), NEXT_RANGE_MS);
    return () => window.clearTimeout(timer);
  }, [state, touched, range]);

  const onRange = (next: Range) => {
    setTouched(true);
    setRange(next);
  };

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
          <CaloriesCard state={state} range={range} onRange={onRange} />
          <FoodCard state={state} range={range} />
          <MusclesCard state={state} />
          <StepsCard state={state} />
          <WaterCard state={state} />
          <WeightCard state={state} />
        </div>
        <p className="home-demo-note">{t("landing.analytics.example")}</p>
      </div>
    </section>
  );
}
