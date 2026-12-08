"use client";

import { Figure } from "@/components/app-ui/Figure";
import { Ring } from "@/components/app-ui/Ring";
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
        { key: "protein", label: t("analytics.protein"), value: today.proteinG, goal: today.proteinGoalG, colors: ["#ff5c61", "#ff9a8b"] as [string, string] },
        { key: "carbs", label: t("analytics.carbs"), value: today.carbsG, goal: today.carbsGoalG, colors: ["#ffb547", "#ffd98a"] as [string, string] },
        { key: "fat", label: t("analytics.fat"), value: today.fatG, goal: today.fatGoalG, colors: ["#5aa9ff", "#9fd0ff"] as [string, string] },
      ]
    : [];

  const ringColors: [string, string] = over ? ["#ffb547", "#ff8a3d"] : ["#2fcf8a", "#7cf0c4"];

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

      <div className="an-today__hero">
        <div
          role="progressbar"
          aria-label={t("analytics.calories")}
          aria-valuemin={0}
          aria-valuemax={goal || 100}
          aria-valuenow={Math.round(consumed ?? 0)}
        >
          <Ring size={150} stroke={14} delayMs={260} tracks={[{ value: consumed == null ? null : ratio(consumed, goal), colors: ringColors }]}>
            <Figure value={consumed} format={fmt} size="lg" />
            <span className="ink-meta">kcal</span>
          </Ring>
        </div>

        <dl className="an-today__io">
          <div>
            <dt className="ink-meta">{t("analytics.history.eaten")}</dt>
            <dd className="ink-figure ink-figure--md">{consumed == null ? "—" : fmt(consumed)}</dd>
          </div>
          <div>
            <dt className="ink-meta">{t("analytics.history.workout_burn")}</dt>
            <dd className="ink-figure ink-figure--md an-today__burn">{today ? fmt(today.caloriesBurned) : "—"}</dd>
          </div>
          <div>
            <dt className="ink-meta">{t("analytics.history.maintenance")}</dt>
            <dd className="ink-figure ink-figure--md">{today?.maintenanceCalories != null ? fmt(today.maintenanceCalories) : "—"}</dd>
          </div>
        </dl>
      </div>
    </>
  );

  return (
    <section className="ink-panel an-today ink-enter" aria-label={t("analytics.calories")}>
      {onOpen ? (
        <button type="button" className="an-today__main ink-press" onClick={onOpen} aria-label={t("analytics.history.title")}>
          {body}
        </button>
      ) : (
        <div className="an-today__main">{body}</div>
      )}

      {macros.length > 0 ? (
        <ul className="an-macros">
          {macros.map((m, i) => (
            <li
              key={m.key}
              role="progressbar"
              aria-label={m.label}
              aria-valuemin={0}
              aria-valuemax={Math.round(m.goal) || 100}
              aria-valuenow={Math.round(m.value)}
            >
              <Ring size={58} stroke={6} delayMs={520 + i * 120} tracks={[{ value: ratio(m.value, m.goal), colors: m.colors }]}>
                <span className="an-macros__pct">{Math.round(ratio(m.value, m.goal) * 100)}</span>
              </Ring>
              <div className="min-w-0">
                <p className="ink-meta">{m.label}</p>
                <p className="an-macros__value">
                  <span className="ink-figure ink-figure--sm">{fmt(m.value)}</span>
                  <span className="an-macros__goal">/ {fmt(m.goal)} g</span>
                </p>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
