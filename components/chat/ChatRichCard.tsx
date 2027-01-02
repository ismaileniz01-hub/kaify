"use client";

import { Activity, CheckCircle2, SkipForward, Target, TrendingUp } from "lucide-react";
import type { ContactId } from "@/lib/contacts";
import { CONTACTS } from "@/lib/contacts";
import { useLang } from "@/lib/lang-context";
import type { MessageType } from "@/lib/types/database.types";
import { WorkoutPlanCard } from "@/components/chat/WorkoutPlanCard";
import { ChatFoodCard } from "@/components/chat/ChatFoodCard";
import { ChatScoreCard } from "@/components/chat/ChatScoreCard";
import { buildMuscleRadar } from "@/lib/chat/muscle-radar";
import { resolvePhysiqueCard } from "@/lib/kaios/context/physique-summary";
import {
  displayPlanLabel,
  resolveFoodCardMacros,
  unwrapChatCardPayload,
} from "@/lib/chat/rich-card-payload";
import { resolveWorkoutPlanDays } from "@/lib/kaios/plan-speech";

type ChatRichCardProps = {
  contactId: ContactId;
  messageType: MessageType;
  payload: unknown;
  fallbackText?: string;
  /** Leo: the scan before this one, for the change chip. */
  previousPayload?: unknown;
  previousText?: string;
  /** The reply just arrived (celebrations play once). */
  fresh?: boolean;
  /** Keeps workout ticks per message. */
  messageId?: string;
};

/** The app's own colours (coach and status tokens), not the stock palette. */
const SCORE_COLORS = ["#ff5c61", "#ffc861", "#5aa9ff", "#3ddc97", "#a98bff", "#ff8a3d"];

function scorePayloadToAnalysis(payload: Record<string, unknown>, fallbackText?: string) {
  const physique = resolvePhysiqueCard(payload, fallbackText);
  const rawScores = physique?.scores ?? {};
  // Muscle scores are on a 0-100 scale (see vision prompt). Keep only numeric
  // entries and clamp defensively so a stray value never breaks the bars.
  const categories = Object.entries(rawScores)
    .filter(([, v]) => typeof v === "number" && Number.isFinite(v))
    .map(([key, score], i) => ({
      key: `analysis.${key}`,
      score: Math.min(100, Math.max(0, score)),
      maxScore: 100,
      color: SCORE_COLORS[i % SCORE_COLORS.length],
    }));
  const values = categories.map((c) => c.score);
  const overallScore =
    physique?.overall != null
      ? Math.round(Math.min(100, Math.max(0, physique.overall)))
      : values.length > 0
        ? Math.round(values.reduce((a, b) => a + b, 0) / values.length)
        : 0;
  const analysis = (payload.analysis ?? payload) as Record<string, unknown>;
  return {
    overallScore,
    scores: rawScores,
    categories,
    tips: Array.isArray(analysis.tips) ? (analysis.tips as string[]) : [],
  };
}

function workoutSetsLabel(
  sets: string | undefined,
  reps: string | undefined,
  translate: (key: string, params?: Record<string, string | number>) => string,
): string | undefined {
  if (sets && reps) return translate("workout.sets", { sets, reps });
  if (sets) return sets;
  if (reps) return String(reps);
  return undefined;
}

export function ChatRichCard({
  contactId,
  messageType,
  payload,
  fallbackText,
  previousPayload,
  previousText,
  fresh = false,
  messageId,
}: ChatRichCardProps) {
  const { t } = useLang();
  const contact = CONTACTS[contactId];
  const { primary, primaryLight, ring } = contact.color;

  if (
    (!payload || typeof payload !== "object" || Array.isArray(payload)) &&
    !fallbackText?.trim()
  ) {
    return null;
  }
  const p =
    payload && typeof payload === "object" && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : {};

  const unwrappedEarly = unwrapChatCardPayload(p);
  const cardType =
    typeof unwrappedEarly.cardType === "string" ? unwrappedEarly.cardType : undefined;
  const showFoodCard =
    contactId === "maya" ||
    messageType === "analysis" ||
    messageType === "photo_analysis" ||
    cardType === "analysis";
  const food = showFoodCard ? resolveFoodCardMacros(p, fallbackText) : null;
  const structuredMeals =
    (messageType === "meal_plan" || cardType === "meal_plan") &&
    Array.isArray(unwrappedEarly.meals) &&
    unwrappedEarly.meals.length > 0;

  // Food analysis (Maya) — macro/calorie card. Kept separate from the body
  // score card so a meal photo never renders an empty "Body Analysis Score".
  // Spoken kcal/protein lines still draw the ring when the payload has no chart.
  if (food && !structuredMeals) {
    return <ChatFoodCard food={food} />;
  }

  if (
    messageType === "score" ||
    messageType === "photo_analysis" ||
    cardType === "score" ||
    contactId === "leo"
  ) {
    const a = scorePayloadToAnalysis(p, fallbackText);
    if (a.categories.length > 0 || a.overallScore > 0) {
      const before =
        previousPayload && typeof previousPayload === "object" && !Array.isArray(previousPayload)
          ? scorePayloadToAnalysis(previousPayload as Record<string, unknown>, previousText)
          : null;
      return (
        <ChatScoreCard
          overallScore={a.overallScore}
          categories={a.categories}
          radar={buildMuscleRadar(a.scores, before?.scores ?? null)}
          previousScore={before && before.overallScore > 0 ? before.overallScore : null}
          fresh={fresh}
          primary={primary}
          primaryLight={primaryLight}
        />
      );
    }
    // Not a physique card — keep looking for a plan card.
  }

  if (messageType === "meal_plan" || cardType === "meal_plan") {
    const mp = unwrapChatCardPayload(p) as {
      totalCalories?: number;
      targetCalories?: number;
      calorie_goal?: number;
      macros?: Record<string, { current: number; target: number }>;
      meals?: { labelKey?: string; label?: string; items?: { name: string; calories: number }[] }[];
    };
    const target =
      mp.targetCalories && mp.targetCalories > 0
        ? mp.targetCalories
        : mp.calorie_goal && mp.calorie_goal > 0
          ? mp.calorie_goal
          : null;
    const total = mp.totalCalories ?? 0;
    const calPct = target ? Math.round((total / target) * 100) : 0;
    return (
      <div
        className="chat-card-unfold mt-2 overflow-hidden rounded-2xl"
        style={{ backgroundColor: "var(--ink-1)", border: "1px solid var(--ink-line)" }}
      >
        <div className="flex items-center gap-3 p-3" style={{ borderBottom: "1px solid var(--ink-line)" }}>
          <div
            className="flex h-14 w-14 items-center justify-center rounded-full text-lg font-semibold text-white"
            style={{ background: `conic-gradient(${primary} ${calPct}%, var(--ink-3) ${calPct}%)` }}
          >
            {target ? `${calPct}%` : total}
          </div>
          <div>
            <p className="text-sm font-bold text-white">{t("meal.calories")}</p>
            <p className="text-xs text-zinc-400">
              {target ? `${total} / ${target} kcal` : `${total} kcal`}
            </p>
          </div>
        </div>
        {mp.macros && (
          <div className="flex flex-col gap-2 p-3">
            {Object.entries(mp.macros).map(([key, data]) => (
              <div key={key} className="flex items-center gap-2">
                <span className="w-16 text-[11px] capitalize text-zinc-400">{key}</span>
                <div
                  className="h-1.5 flex-1 rounded-full bg-zinc-800"
                  role="progressbar"
                  aria-label={key}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(Math.min(100, (data.current / data.target) * 100))}
                  aria-valuetext={`${data.current}g / ${data.target}g`}
                >
                  <div
                    className="h-full rounded-full bg-emerald-500"
                    style={{ width: `${Math.min(100, (data.current / data.target) * 100)}%` }}
                  />
                </div>
                <span className="text-[11px] text-zinc-400">
                  {data.current}g / {data.target}g
                </span>
              </div>
            ))}
          </div>
        )}
        {Array.isArray(mp.meals) && mp.meals.length > 0 && (
          <div className="flex flex-col gap-2 p-3" style={{ borderTop: "1px solid var(--ink-line)" }}>
            {mp.meals.map((meal, i) => (
              <div key={i}>
                <p className="mb-1 text-[11px] font-bold text-zinc-300">
                  {displayPlanLabel(meal.labelKey ?? meal.label, t)}
                </p>
                {(meal.items ?? []).map((item, j) => (
                  <div key={j} className="flex items-center justify-between ps-3">
                    <span className="text-[11px] text-zinc-400">{item.name}</span>
                    <span className="text-[11px] text-zinc-500">{item.calories} kcal</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (
    messageType === "workout_plan" ||
    (contactId === "alex" && messageType !== "daily_summary")
  ) {
    const days = resolveWorkoutPlanDays(p, fallbackText);
    if (days.length > 0) {
      const unwrapped = unwrapChatCardPayload(p);
      const titleKey =
        typeof unwrapped.titleKey === "string" ? unwrapped.titleKey : "workout.weekly_title";
      const durationKey =
        typeof unwrapped.durationKey === "string" ? unwrapped.durationKey : "";
      const exerciseCount = days.reduce((sum, day) => sum + day.exercises.length, 0);
      const subtitle = durationKey
        ? t(durationKey)
        : `${days.length} · ${exerciseCount} ${t("workout.exercises")}`;
      const tips = Array.isArray(unwrapped.tips)
        ? (unwrapped.tips as unknown[]).filter((tip): tip is string => typeof tip === "string")
        : [];
      return (
        <WorkoutPlanCard
          className="mt-2"
          primary={primary}
          primaryLight={primaryLight}
          ring={ring}
          title={t(titleKey)}
          subtitle={subtitle}
          days={days.map((day) => ({
            day: displayPlanLabel(day.day, t),
            focus: displayPlanLabel(day.focus, t),
            exercises: day.exercises.map((ex) => ({
              name: ex.name,
              sets: ex.sets,
              reps: ex.reps,
              setsLabel: workoutSetsLabel(ex.sets, ex.reps, t),
              notes: ex.notes,
            })),
          }))}
          tipsLabel={tips.length > 0 ? t("workout.tips") : undefined}
          tips={tips}
          doneKey={messageId}
        />
      );
    }
    if (messageType === "workout_plan") return null;
  }

  if (messageType === "daily_summary" || cardType === "daily_summary") {
    const ds = p as {
      greeting?: string;
      workout?: { completed?: string; next?: string; status?: string };
      nutrition?: {
        calories?: { current: number; target: number };
        protein?: { current: number; target: number };
        highlight?: string;
      };
      bodyScore?: { focus?: string };
      motivation?: string;
    };
    const calPct = ds.nutrition?.calories
      ? Math.round((ds.nutrition.calories.current / ds.nutrition.calories.target) * 100)
      : 0;
    return (
      <div
        className="chat-card-unfold mt-2 overflow-hidden rounded-2xl"
        style={{ backgroundColor: "var(--ink-1)", border: "1px solid var(--ink-line)" }}
      >
        <div className="flex items-center gap-3 p-3" style={{ borderBottom: "1px solid var(--ink-line)" }}>
          <Activity className="h-6 w-6" style={{ color: primary }} />
          <p className="text-sm font-bold text-white">{ds.greeting ?? t("chat.rich.daily_summary")}</p>
        </div>
        {ds.workout && (
          <div className="p-3 text-xs text-zinc-300" style={{ borderBottom: "1px solid var(--ink-line)" }}>
            <p className="font-bold text-zinc-400">{t("chat.rich.workout")}</p>
            <p className="flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--good)]" aria-hidden />
              {ds.workout.completed}
            </p>
            <p className="flex items-center gap-1.5">
              <SkipForward className="h-3.5 w-3.5 shrink-0 text-[var(--fg-3)]" aria-hidden />
              {ds.workout.next}
            </p>
            <p className="text-green-400">{ds.workout.status}</p>
          </div>
        )}
        {ds.nutrition && (
          <div className="p-3 text-xs" style={{ borderBottom: "1px solid var(--ink-line)" }}>
            <p className="font-bold text-zinc-400">{t("chat.rich.nutrition")}</p>
            <div
              className="mt-1 h-1.5 rounded-full bg-zinc-800"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={calPct}
              aria-label={t("chat.rich.nutrition")}
            >
              <div className="h-full rounded-full" style={{ width: `${calPct}%`, backgroundColor: primary }} />
            </div>
            <p className="mt-1 text-zinc-300">{ds.nutrition.highlight}</p>
          </div>
        )}
        {ds.bodyScore?.focus && (
          <div className="p-3 text-xs text-zinc-300" style={{ borderBottom: "1px solid var(--ink-line)" }}>
            <p className="flex items-center gap-1 font-bold text-zinc-400">
              <Target className="h-3 w-3" /> {t("chat.rich.body")}
            </p>
            <p>{ds.bodyScore.focus}</p>
          </div>
        )}
        {ds.motivation && (
          <div className="p-3 text-xs leading-relaxed text-zinc-200">
            <TrendingUp className="mb-1 inline h-3 w-3" /> {ds.motivation}
          </div>
        )}
      </div>
    );
  }

  return null;
}
