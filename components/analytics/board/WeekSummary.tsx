"use client";

import type { CSSProperties } from "react";
import { Figure } from "@/components/app-ui/Figure";
import { formatNumber } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import { summarizeWeeklyEnergy } from "@/lib/analytics/weekly-energy";
import type { CalorieDayDTO, WeeklyFitnessScoreDTO } from "@/lib/services/analytics.service";

const LB_PER_KG = 2.205;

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
    <section className="ink-panel an-ledger ink-enter" style={{ "--i": 7 } as CSSProperties} aria-labelledby="an-ledger-title">
      <div className="an-ledger__head">
        <h2 id="an-ledger-title" className="ink-heading an-tag">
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
  const { t, lang } = useLang();
  if (!score) return null;
  const pct = Math.min(100, Math.max(0, Math.round(score.weeklyGoalPercent)));

  return (
    <section className="ink-panel an-score ink-enter" style={{ "--i": 8 } as CSSProperties} aria-labelledby="an-score-title">
      <div className="an-score__top">
        <h2 id="an-score-title" className="ink-heading an-tag">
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
              <stop offset="55%" stopColor="#b48cff" />
              <stop offset="100%" stopColor="#ff8a9a" />
            </linearGradient>
          </defs>
          <path d="M16 100 A84 84 0 0 1 184 100" pathLength={100} className="an-gauge__track" />
          {pct > 0 ? (
            <path
              d="M16 100 A84 84 0 0 1 184 100"
              pathLength={100}
              className="an-gauge__fill"
              style={{ "--gauge-off": 100 - pct } as CSSProperties}
            />
          ) : null}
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
