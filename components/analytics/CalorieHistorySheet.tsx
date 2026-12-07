"use client";

import type { CalorieDayDTO } from "@/lib/services/analytics.service";
import { useLang } from "@/lib/lang-context";
import { formatDate, formatNumber } from "@/lib/i18n/format";
import { MotionDialog } from "@/components/ui/MotionDialog";

export function CalorieHistorySheet({
  days,
  onClose,
}: {
  days: CalorieDayDTO[];
  onClose: () => void;
}) {
  const { t, lang } = useLang();
  const fmt = (n: number) => formatNumber(Math.round(n), lang);
  const hasAny = days.some(
    (d) => d.caloriesConsumed > 0 || d.caloriesBurned > 0 || d.workoutsCompleted > 0,
  );

  return (
    // K-078: MotionDialog gives focus, inert background, ESC and a Tab trap.
    <MotionDialog
      open
      onClose={onClose}
      labelledBy="calorie-history-title"
      variant="sheet"
      className="z-[70]"
      panelClassName="an-sheet w-full max-w-md sm:rounded-2xl"
    >
      <div className="an-sheet__body">
        <div className="an-sheet__head">
          <h2 id="calorie-history-title" className="ink-heading">
            {t("analytics.history.title")}
          </h2>
          <button type="button" onClick={onClose} className="an-link touch-44">
            {t("analytics.history.close")}
          </button>
        </div>
        {!hasAny ? (
          <p className="ink-meta">{t("analytics.history.empty")}</p>
        ) : (
          <ul className="an-history" data-sheet-scroll="">
            {[...days].reverse().map((day) => {
              const totalBurn = day.maintenanceCalories + day.caloriesBurned;
              const net = day.caloriesConsumed - totalBurn;
              return (
                <li key={day.date} className="an-history__day">
                  <div className="an-history__top">
                    <p className="ink-label">
                      {formatDate(`${day.date}T12:00:00`, lang, { weekday: "long", day: "numeric", month: "short" })}
                    </p>
                    <p className="an-history__net">
                      {day.foodLogged
                        ? `${t("analytics.history.net")} ${net > 0 ? "+" : net < 0 ? "−" : ""}${fmt(Math.abs(net))} kcal`
                        : t("analytics.history.no_food_log")}
                    </p>
                  </div>
                  <dl className="an-history__grid">
                    <div>
                      <dt>{t("analytics.history.eaten")}</dt>
                      <dd>{fmt(day.caloriesConsumed)}</dd>
                    </div>
                    <div>
                      <dt>{t("analytics.history.intake_target")}</dt>
                      <dd>{fmt(day.calorieGoal)}</dd>
                    </div>
                    <div>
                      <dt>{t("analytics.history.maintenance")}</dt>
                      <dd>{fmt(day.maintenanceCalories)}</dd>
                    </div>
                    <div>
                      <dt>
                        <span className="ink-dot" data-coach="alex" /> {t("analytics.history.workout_burn")}
                        {day.workoutsCompleted > 0 ? ` · ${day.workoutsCompleted}` : ""}
                      </dt>
                      <dd>{fmt(day.caloriesBurned)}</dd>
                    </div>
                    <div>
                      <dt>{t("analytics.history.total_burn")}</dt>
                      <dd>{fmt(totalBurn)}</dd>
                    </div>
                  </dl>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </MotionDialog>
  );
}
