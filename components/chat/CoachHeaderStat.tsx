"use client";

import type { CSSProperties } from "react";
import { Dumbbell, Flame, Scale } from "lucide-react";
import type { ContactId } from "@/lib/contacts";
import { coachHeaderStat } from "@/lib/chat/header-stat";
import { formatNumber } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import { useSessionData } from "@/lib/session-context";

/**
 * A small chip in the chat header with the figure this coach looks after:
 * Maya today's calories against the goal, Alex this week's workouts, Leo the
 * last weight, Kai the streak. Nothing shows when the figure is unknown.
 */
export function CoachHeaderStat({ coachId }: { coachId: ContactId }) {
  const { t, lang, unit } = useLang();
  const { home, profile } = useSessionData();
  const stat = coachHeaderStat(coachId, {
    home,
    weightKg: profile?.weightKg ?? null,
    imperial: unit === "imperial",
  });
  if (!stat) return null;

  if (stat.kind === "calories") {
    const shown = Math.min(stat.percent, 100);
    return (
      <span
        className="chat-stat"
        role="img"
        aria-label={`${t("goals.calories")}: ${stat.percent}%`}
        style={{ "--pct": shown } as CSSProperties}
      >
        <svg className="chat-stat__ring" viewBox="0 0 20 20" aria-hidden>
          <circle cx="10" cy="10" r="8" pathLength={100} />
          <circle cx="10" cy="10" r="8" pathLength={100} className="chat-stat__arc" />
        </svg>
        <span className="chat-stat__value">{stat.percent}%</span>
      </span>
    );
  }

  const [Icon, value, label] =
    stat.kind === "workouts"
      ? [Dumbbell, `${stat.done}/${stat.target}`, t("analytics.workouts_week")]
      : stat.kind === "weight"
        ? [
            Scale,
            `${formatNumber(stat.value, lang, { maximumFractionDigits: 1 })} ${stat.unit}`,
            t("analytics.weight"),
          ]
        : [Flame, formatNumber(stat.days, lang), t("nav.streak")];

  return (
    <span className="chat-stat" role="img" aria-label={`${label}: ${value}`}>
      <Icon className="chat-stat__icon" aria-hidden />
      <span className="chat-stat__value">{value}</span>
    </span>
  );
}
