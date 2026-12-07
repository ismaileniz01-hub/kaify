"use client";

import type { CSSProperties } from "react";
import { Figure } from "@/components/app-ui/Figure";
import { formatNumber } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import type { AnalyticsDailyDTO } from "@/lib/services/analytics.service";

function ratio(value: number, goal: number): number {
  return goal > 0 ? Math.min(1, Math.max(0, value / goal)) : 0;
}

/** Today's intake against the target, with the three macros under it. */
export function TodayPanel({ today, onOpen }: { today: AnalyticsDailyDTO | null; onOpen?: () => void }) {
  const { t, lang } = useLang();
  const fmt = (n: number) => formatNumber(Math.round(n), lang);
  const consumed = today?.caloriesConsumed ?? null;
  const goal = today?.calorieGoal ?? 0;
  const over = consumed != null && goal > 0 && consumed > goal;

  const macros = today
    ? [
        { key: "protein", label: t("analytics.protein"), value: today.proteinG, goal: today.proteinGoalG },
        { key: "carbs", label: t("analytics.carbs"), value: today.carbsG, goal: today.carbsGoalG },
        { key: "fat", label: t("analytics.fat"), value: today.fatG, goal: today.fatGoalG },
      ]
    : [];

  const body = (
    <>
      <div className="an-today__top">
        <p className="ink-label an-tag">
          <span className="ink-dot" data-coach="maya" />
          {t("analytics.calories")}
        </p>
        <p className="ink-meta">
          {t("analytics.history.intake_target")} <span className="an-num">{goal ? fmt(goal) : "—"}</span>
        </p>
      </div>

      <div className="an-today__figure">
        <Figure value={consumed} format={fmt} size="xl" unit="kcal" />
      </div>

      <div
        className="ink-meter an-today__meter"
        role="progressbar"
        aria-label={t("analytics.calories")}
        aria-valuemin={0}
        aria-valuemax={goal || 100}
        aria-valuenow={Math.round(consumed ?? 0)}
        style={{ "--fill": ratio(consumed ?? 0, goal), "--meter": over ? "var(--warn)" : "var(--coach-maya)" } as CSSProperties}
      >
        <span />
      </div>

      <dl className="an-today__io">
        <div>
          <dt className="ink-meta">{t("analytics.history.eaten")}</dt>
          <dd className="ink-figure ink-figure--sm">{consumed == null ? "—" : fmt(consumed)}</dd>
        </div>
        <div>
          <dt className="ink-meta">{t("analytics.history.workout_burn")}</dt>
          <dd className="ink-figure ink-figure--sm">{today ? fmt(today.caloriesBurned) : "—"}</dd>
        </div>
        <div>
          <dt className="ink-meta">{t("analytics.history.maintenance")}</dt>
          <dd className="ink-figure ink-figure--sm">{today?.maintenanceCalories != null ? fmt(today.maintenanceCalories) : "—"}</dd>
        </div>
      </dl>
    </>
  );

  return (
    <section className="ink-panel an-today" aria-label={t("analytics.calories")}>
      {onOpen ? (
        <button type="button" className="an-today__main ink-press" onClick={onOpen} aria-label={t("analytics.history.title")}>
          {body}
        </button>
      ) : (
        <div className="an-today__main">{body}</div>
      )}

      {macros.length > 0 ? (
        <ul className="an-macros">
          {macros.map((m) => (
            <li key={m.key}>
              <p className="ink-meta">{m.label}</p>
              <p className="an-macros__value">
                <span className="ink-figure ink-figure--sm">{fmt(m.value)}</span>
                <span className="an-macros__goal">/ {fmt(m.goal)} g</span>
              </p>
              <div
                className="ink-meter"
                role="progressbar"
                aria-label={m.label}
                aria-valuemin={0}
                aria-valuemax={Math.round(m.goal) || 100}
                aria-valuenow={Math.round(m.value)}
                style={{ "--fill": ratio(m.value, m.goal), "--meter": "var(--fg-2)" } as CSSProperties}
              >
                <span />
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
