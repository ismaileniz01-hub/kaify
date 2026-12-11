"use client";

import type { CSSProperties } from "react";
import { useScrollReveal } from "@/hooks/useScrollReveal";
import { formatNumber } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import { summarizeWeeklyEnergy } from "@/lib/analytics/weekly-energy";
import type { CalorieDayDTO } from "@/lib/services/analytics.service";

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
