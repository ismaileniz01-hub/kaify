"use client";

import type { CSSProperties } from "react";
import { Figure } from "@/components/app-ui/Figure";
import { useScrollReveal } from "@/hooks/useScrollReveal";
import { formatNumber } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import { summarizeWeeklyEnergy } from "@/lib/analytics/weekly-energy";
import type { CalorieDayDTO, WeeklyFitnessScoreDTO } from "@/lib/services/analytics.service";

const LB_PER_KG = 2.205;
const GAUGE_TICKS = Array.from({ length: 11 }, (_, i) => i * 10);

/** A point on the gauge arc (centre 100,100, radius r) at pct of the sweep. */
function arcPoint(pct: number, r: number) {
  const a = Math.PI * (1 - pct / 100);
  return { x: 100 + r * Math.cos(a), y: 100 - r * Math.sin(a) };
}

/** The week's calorie budget and energy balance, as a short ledger. */
export function WeekLedger({
  days,
  calorieGoal,
  maintenanceCalories,
}: {
  days: CalorieDayDTO[];
  calorieGoal: number;
  maintenanceCalories: number | null | undefined;
}) {
  const { t, lang, unit } = useLang();
  const s = summarizeWeeklyEnergy(days, { calorieGoal, maintenanceCalories });
  const { ref, visible } = useScrollReveal<HTMLElement>({ threshold: 0.3 });
  const budgetPct = s.budgetTargetToDate > 0 ? Math.min(100, (s.consumed / s.budgetTargetToDate) * 100) : 0;
  const fmt = (n: number) => formatNumber(Math.round(n), lang);
  const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmt(Math.abs(n))}`;
  const estimate = s.estimatedWeightChangeKg;
  const estimateText =
    estimate == null
      ? null
      : `${estimate > 0 ? "+" : estimate < 0 ? "−" : ""}${formatNumber(
          Math.abs(unit === "imperial" ? estimate * LB_PER_KG : estimate),
          lang,
          { minimumFractionDigits: 1, maximumFractionDigits: 1 },
        )} ${unit === "imperial" ? "lb" : "kg"}`;

  return (
    <section
      ref={ref}
      className="ink-panel an-ledger an-reveal ink-enter"
      data-seen={visible ? "" : undefined}
      style={{ "--i": 7 } as CSSProperties}
      aria-labelledby="an-ledger-title"
    >
      <div className="an-ledger__head">
        <h2 id="an-ledger-title" className="ink-kicker an-tag">
          <span className="ink-dot" data-coach="leo" />
          {t("analytics.weekly_energy.balance_title")}
        </h2>
        <span className="an-chip">
          {t("analytics.weekly_energy.logged_days", { logged: s.loggedDays, elapsed: s.elapsedDays })}
        </span>
      </div>

      <dl className="an-ledger__rows">
        <div className="an-ledger__row">
          <dt>{t("analytics.weekly_energy.budget_title")}</dt>
          <dd>
            <span className="ink-figure ink-figure--sm">{fmt(s.consumed)}</span>
            <span className="an-ledger__of"> / {fmt(s.budgetTargetToDate)} kcal</span>
          </dd>
        </div>
        <div className="an-meter" data-tone={s.over > 0 ? "warn" : "good"} aria-hidden>
          <span className="an-meter__fill" style={{ "--meter": `${budgetPct}%` } as CSSProperties} />
        </div>
        <div className="an-ledger__row">
          <dt />
          <dd className="an-ledger__note" data-tone={s.over > 0 ? "warn" : "good"}>
            {s.over > 0
              ? t("analytics.weekly_energy.over", { value: fmt(s.over) })
              : t("analytics.weekly_energy.remaining", { value: fmt(s.remaining) })}
          </dd>
        </div>
        <div className="an-ledger__row">
          <dt>{t("analytics.weekly_energy.burn_total")}</dt>
          <dd>
            <span className="ink-figure ink-figure--sm">{fmt(s.energyBurned)}</span>
            <span className="an-ledger__of"> kcal</span>
          </dd>
        </div>
        <div className="an-ledger__row">
          <dt>{t("analytics.weekly_energy.net")}</dt>
          <dd>
            <span className="ink-figure ink-figure--sm">{signed(s.energyBalance)}</span>
            <span className="an-ledger__of"> kcal</span>
          </dd>
        </div>
      </dl>

      <p className="ink-meta an-ledger__estimate">
        {estimateText == null
          ? t("analytics.weekly_energy.estimate_unavailable")
          : t("analytics.weekly_energy.estimate", { value: estimateText })}
      </p>
    </section>
  );
}

/** How much of the weekly targets is reached, and what it is made of. */
export function WeekScore({ score }: { score: WeeklyFitnessScoreDTO | null | undefined }) {
  return score ? <WeekScoreBody score={score} /> : null;
}

function WeekScoreBody({ score }: { score: WeeklyFitnessScoreDTO }) {
  const { t, lang } = useLang();
  // The observer needs the section mounted, so it lives below the null check.
  const { ref, visible } = useScrollReveal<HTMLElement>({ threshold: 0.35 });
  const pct = Math.min(100, Math.max(0, Math.round(score.weeklyGoalPercent)));
  const tip = arcPoint(pct, 84);

  return (
    <section
      ref={ref}
      data-seen={visible ? "" : undefined}
      className="ink-panel an-score an-reveal ink-enter" style={{ "--i": 8 } as CSSProperties} aria-labelledby="an-score-title">
      <div className="an-score__top">
        <h2 id="an-score-title" className="ink-kicker an-tag">
          <span className="ink-dot" data-coach="kai" />
          {t("analytics.weekly_score.goal_progress")}
        </h2>
        <p className="ink-meta">{t("analytics.weekly_score.goal_hint")}</p>
      </div>
      <div
        className="an-gauge"
        role="progressbar"
        aria-label={t("analytics.weekly_score.goal_progress")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        <svg viewBox="0 0 200 110" aria-hidden>
          <defs>
            <linearGradient id="an-gauge-g" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#7c3aed" />
              <stop offset="55%" stopColor="#a98bff" />
              <stop offset="100%" stopColor="#ff8a9a" />
            </linearGradient>
          </defs>
          <path d="M16 100 A84 84 0 0 1 184 100" pathLength={100} className="an-gauge__track" />
          {GAUGE_TICKS.map((v) => {
            const a = arcPoint(v, 66);
            const b = arcPoint(v, v % 50 === 0 ? 60 : 63);
            return (
              <line
                key={v}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                className="an-gauge__tick"
                data-lit={v <= pct ? "" : undefined}
                style={{ "--t": v } as CSSProperties}
              />
            );
          })}
          {pct > 0 ? (
            <path
              d="M16 100 A84 84 0 0 1 184 100"
              pathLength={100}
              className="an-gauge__fill"
              style={{ "--gauge-off": 100 - pct } as CSSProperties}
            />
          ) : null}
          {pct > 0 ? <circle cx={tip.x} cy={tip.y} r={5} className="an-gauge__tip" /> : null}
        </svg>
        <div className="an-gauge__center">
          <Figure value={pct} format={(n) => formatNumber(Math.round(n), lang)} size="xl" unit="%" />
        </div>
      </div>
      <dl className="an-score__parts">
        <div>
          <dt className="ink-meta">{t("analytics.weekly_score.food")}</dt>
          <dd>{t("analytics.weekly_score.food_days", { count: score.foodDaysLogged })}</dd>
        </div>
        <div>
          <dt className="ink-meta">{t("analytics.weekly_score.body")}</dt>
          <dd>{t("analytics.weekly_score.body_scans", { count: score.bodyScansCount })}</dd>
        </div>
      </dl>
    </section>
  );
}
