"use client";

import type { CSSProperties } from "react";
import type { FoodCardMacros } from "@/lib/chat/rich-card-payload";
import { formatNumber } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import { useSessionOptional } from "@/lib/session-context";

/** Same macro colours as the analytics nutrition card. */
export const MACRO_COLORS = { protein: "#ff6b8a", carb: "#ffc861", fat: "#5aa9ff" } as const;

/**
 * Maya's meal card: the meal's calories in a ring split by where they come
 * from, its share of the day's calorie goal, and the three macros as bars
 * in the analytics colours.
 */
export function ChatFoodCard({ food }: { food: FoodCardMacros }) {
  const { t, lang } = useLang();
  const goal = useSessionOptional()?.home?.goals.calorieGoal ?? 0;
  const cal = Math.round(food.calories ?? 0);
  const macros = [
    { key: "protein", label: t("analysis.protein"), grams: Math.round(food.protein ?? 0), color: MACRO_COLORS.protein, kcal: 4 },
    { key: "carb", label: t("analysis.carb"), grams: Math.round(food.carb ?? 0), color: MACRO_COLORS.carb, kcal: 4 },
    { key: "fat", label: t("analysis.fat"), grams: Math.round(food.fat ?? 0), color: MACRO_COLORS.fat, kcal: 9 },
  ];
  const totalG = macros.reduce((sum, m) => sum + m.grams, 0) || 1;
  const energy = macros.map((m) => m.grams * m.kcal);
  const energyTotal = energy.reduce((a, b) => a + b, 0);
  let acc = 0;
  const stops =
    energyTotal > 0
      ? macros
          .map((m, i) => {
            const from = (acc / energyTotal) * 100;
            acc += energy[i];
            return `${m.color} ${from}% ${(acc / energyTotal) * 100}%`;
          })
          .join(", ")
      : "var(--ink-3) 0 100%";
  const share = goal > 0 ? Math.min(cal / goal, 1) : null;

  return (
    <div className="chat-card-unfold chat-food mt-2">
      <div className="chat-food__head">
        <div className="chat-food__ring" style={{ background: `conic-gradient(${stops})` }}>
          <span className="chat-food__kcal">{formatNumber(cal, lang)}</span>
          <span className="chat-food__unit">kcal</span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-white">{t("analysis.calories")}</p>
          {share != null ? (
            <>
              <p className="chat-food__goal">
                {t("meal.calorie_progress", {
                  current: formatNumber(cal, lang),
                  target: formatNumber(goal, lang),
                })}
              </p>
              <span className="chat-food__meter" aria-hidden>
                <span style={{ "--share": share } as CSSProperties} />
              </span>
            </>
          ) : (
            <p className="text-xs text-zinc-400">{t("analysis.macros")}</p>
          )}
        </div>
      </div>
      <div className="flex flex-col gap-2.5 p-3">
        {macros.map((m) => (
          <div key={m.key} className="flex items-center gap-2" style={{ "--macro": m.color } as CSSProperties}>
            <span className="chat-food__label">{m.label}</span>
            <div
              className="chat-food__bar"
              role="progressbar"
              aria-label={m.label}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round((m.grams / totalG) * 100)}
              aria-valuetext={`${m.grams}g`}
            >
              <span style={{ width: `${(m.grams / totalG) * 100}%` }} />
            </div>
            <span className="chat-food__grams">{m.grams}g</span>
          </div>
        ))}
      </div>
    </div>
  );
}
