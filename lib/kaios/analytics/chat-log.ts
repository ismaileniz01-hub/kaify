/**
 * Deterministic chat → analytics pending confirmation.
 * Same class of gap as Maya food logs: KAIOS does not run the legacy
 * analytics LLM, so reported workouts/water never reached the analysis page.
 */

import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { resolveWeightKg } from "@/lib/supabase/profile-compat";
import { localTodayDate } from "@/lib/date-utils";
import { parseLocaleNumber } from "@/lib/kaios/nutrition/parse-macros";
import { createPendingAnalyticsCard } from "@/lib/services/analytics-confirmation.service";
import {
  previousOffersMealSave,
  type CoachId,
} from "@/lib/kaios/routing/intent";
import {
  confirmationCardFromPending,
  type AnalyticsDelta,
  type ChatConfirmationPayload,
} from "@/lib/analytics/confirmation-payload";
import type { ActionTruthRecord } from "@/lib/kaios/tools/action-truth";
import {
  estimateCaloriesFromWorkoutPlan,
  looksLikeWorkoutCompletion,
  parseCaloriesBurnedFromText,
  parseWorkoutCompletion,
  type WorkoutPlanForBurn,
} from "@/lib/kaios/analytics/workout-log";
import type { CoachLogSignal } from "@/lib/kaios/analytics/log-marker";

export type ChatLogPatch = {
  summary: string;
  /** K-024: amounts to add on confirm, never a computed daily total. */
  delta: AnalyticsDelta;
  tool: string;
  /**
   * A workout that counts once a day: if the "I did this" button or another
   * card logged today's workout before this card is answered, it adds none.
   */
  oncePerDay?: boolean;
};

export {
  looksLikeWorkoutCompletion,
  parseWorkoutCompletion,
  parseCaloriesBurnedFromText,
  estimateCaloriesFromWorkoutPlan,
} from "@/lib/kaios/analytics/workout-log";

/** K-025: "1.500 ml" is fifteen hundred, not 1.5. */
const parseNum = parseLocaleNumber;

const DRINK_VERB_RE = /\b(içtim|ictim|i\s+drank|drank|i\s+had)\b/i;
const WATER_NUDGE_RE =
  /\b(su|suyu|water|hydrat|agua|wasser|eau|ماء|bardak)\b/i;
const WATER_YES_RE =
  /^(?:ok|okay|tamam|evet|yes|yep|yeah|olur|içtim|ictim|içerim|icerim|sure)[\s!.?…]*$/iu;
const GLASS_RE = /\b(?:bir\s+bardak|a\s+glass|bardak\s+su)\b/i;
const GLASS_LITERS = 0.25;
/** K-100: "2 bardak" / "three glasses" — a count before the glass word. */
const GLASS_COUNT_RE =
  /(?<!\p{L})(\d{1,2}|bir|iki|üç|uc|dört|dort|beş|bes|a|an|one|two|three|four|five)\s+(?:bardak|glass(?:es)?)(?!\p{L})/iu;
const GLASS_COUNT_WORDS: Record<string, number> = {
  bir: 1, a: 1, an: 1, one: 1,
  iki: 2, two: 2,
  üç: 3, uc: 3, three: 3,
  dört: 4, dort: 4, four: 4,
  beş: 5, bes: 5, five: 5,
};
const MAX_GLASSES = 12;
/** K-100: beer, coffee, juice and the like are not water. */
const NON_WATER_RE =
  /(?<!\p{L})(?:bira|beer|şarap|sarap|wine|rakı|raki|vodka|viski|whisk(?:e)?y|gin|tekila|tequila|kokteyl|cocktail|alkol|alcohol|kola|cola|coke|gazoz|meyve\s+suyu|portakal\s+suyu|juice|kahve|coffee|çay|cay|tea|enerji\s+içeceği|energy\s+drink|süt|sut|milk|ayran|smoothie)(?!\p{L})/iu;
const EXPLICIT_WATER_RE = /(?<!\p{L})(?:su|water|agua|wasser|eau|ماء)(?!\p{L})/iu;

function glassLiters(message: string): number | null {
  const match = message.match(GLASS_COUNT_RE);
  if (!match?.[1]) return GLASS_RE.test(message) ? GLASS_LITERS : null;
  const word = match[1].toLowerCase();
  const count = /^\d+$/.test(word) ? Number(word) : (GLASS_COUNT_WORDS[word] ?? 1);
  if (count <= 0 || count > MAX_GLASSES) return null;
  return Math.round(count * GLASS_LITERS * 100) / 100;
}

/**
 * A short reply that only says "yes, save it" (in the languages most users
 * write in). "evet kaydet" or "sí, guárdalo" used to miss, so the card was
 * never saved and kept asking. The coach's ⟦log:yes⟧ marker covers the rest.
 */
const CHAT_YES_WORD =
  "(?:ok(?:ay)?|tamam(?:dır)?|evet|olur|aynen|tabii?|elbette|kesinlikle|kaydet|kaydedelim|kaydedebilirsin|ekle|ekleyelim|ekleyebilirsin|yes|yep|yeah|yup|sure|please|save(?:\\s+it)?|add(?:\\s+it)?|log(?:\\s+it)?|go\\s+ahead|ja|jawohl|gerne|bitte|speichern|oui|d'accord|vas-y|sí|si|claro|vale|guárdalo|sim|pode|salva|да|давай|сохрани|نعم|أجل|lütfen|lutfen|içtim|ictim|içerim|icerim)";
const CHAT_YES_RE = new RegExp(
  `^${CHAT_YES_WORD}(?:[\\s,]+${CHAT_YES_WORD}){0,3}[\\s!.?…👍✅]*$`,
  "iu",
);
const CHAT_NO_RE =
  /^(?:hayır|hayir|yok|gerek\s+yok|istemiyorum|kaydetme|ekleme|no|nope|nah|no\s+thanks|don'?t|nein|non|не\s+надо|нет|لا)[\s!.?…👎❌]*$/iu;

export function looksLikeChatYes(message: string): boolean {
  const text = message.trim();
  return WATER_YES_RE.test(text) || CHAT_YES_RE.test(text);
}

/** A short reply that only says "no, don't save it". */
export function looksLikeChatNo(message: string): boolean {
  return CHAT_NO_RE.test(message.trim());
}

function looksLikeWaterYes(
  message: string,
  previousAssistant?: string,
): boolean {
  const prev = previousAssistant?.trim() ?? "";
  if (!prev || !WATER_NUDGE_RE.test(prev)) return false;
  if (previousOffersMealSave(prev)) return false;
  return looksLikeChatYes(message);
}

export function parseHydrationLiters(
  message: string,
  previousAssistant?: string,
): number | null {
  const msg = message.trim();
  if (NON_WATER_RE.test(msg) && !EXPLICIT_WATER_RE.test(msg)) return null;
  if (DRINK_VERB_RE.test(msg)) {
    const ml = msg.match(/(\d+(?:[.,]\d+)?)\s*ml\b/i);
    if (ml?.[1]) {
      const n = parseNum(ml[1]);
      if (n == null || n <= 0) return null;
      return Math.round((n / 1000) * 100) / 100;
    }
    const liters = msg.match(
      /(\d+(?:[.,]\d+)?)\s*(?:l\b|lt\b|litre|liter|liters)/i,
    );
    if (liters?.[1]) {
      const n = parseNum(liters[1]);
      if (n == null || n <= 0 || n > 30) return null;
      return Math.round(n * 100) / 100;
    }
    const glasses = glassLiters(msg);
    if (glasses != null) return glasses;
  }
  if (GLASS_RE.test(msg) && looksLikeWaterYes(msg, previousAssistant)) {
    return GLASS_LITERS;
  }
  if (looksLikeWaterYes(msg, previousAssistant)) return GLASS_LITERS;
  if (
    previousAssistant &&
    WATER_NUDGE_RE.test(previousAssistant) &&
    DRINK_VERB_RE.test(msg)
  ) {
    return GLASS_LITERS;
  }
  return null;
}

function planFromPayload(payload: unknown): WorkoutPlanForBurn | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return null;
  }
  const root = payload as Record<string, unknown>;
  const nested =
    (root.data as Record<string, unknown> | undefined) ??
    (root.ui as Record<string, unknown> | undefined) ??
    root;
  const days = nested.days ?? root.days;
  const exercises = nested.exercises ?? root.exercises;
  if (!Array.isArray(days) && !Array.isArray(exercises)) return null;
  return {
    days: Array.isArray(days) ? (days as WorkoutPlanForBurn["days"]) : undefined,
    exercises: Array.isArray(exercises)
      ? (exercises as WorkoutPlanForBurn["exercises"])
      : undefined,
  };
}

export function patchForCoachChatLog(
  coach: CoachId,
  userMessage: string,
  opts?: {
    currentWorkouts?: number;
    currentBurned?: number;
    currentWater?: number;
    sessionKcal?: number | null;
    sessionHint?: string;
    previousAssistant?: string;
    /** The coach's own log marker; wins over the regex guesses. */
    modelSignal?: CoachLogSignal | null;
  },
): ChatLogPatch | null {
  const signal = opts?.modelSignal ?? null;
  if (coach === "maya") {
    const liters =
      signal?.kind === "water"
        ? signal.liters
        : parseHydrationLiters(userMessage, opts?.previousAssistant);
    if (liters == null) return null;
    return {
      tool: "recordHydration",
      summary: `${liters}L water`,
      delta: { waterLiters: Math.round(liters * 100) / 100 },
    };
  }
  if (coach === "alex") {
    const workout =
      signal?.kind === "workout"
        ? {
            workoutsCompleted: signal.workouts,
            caloriesBurned: signal.caloriesBurned,
            explicitCount: signal.explicitCount,
          }
        : parseWorkoutCompletion(userMessage);
    if (!workout) return null;
    const rawKcal = workout.caloriesBurned ?? opts?.sessionKcal ?? null;
    const sessionKcal = rawKcal != null && rawKcal >= 50 ? rawKcal : null;
    // Product decision (Dec 18): one workout a day, whether it came from the
    // "I did this" button or from Alex, unless they say it is another one.
    const loggedToday = (opts?.currentWorkouts ?? 0) >= 1 && workout.explicitCount !== true;
    if (loggedToday) {
      // Today's workout and its burn are already in: nothing new to ask.
      if (sessionKcal == null || (opts?.currentBurned ?? 0) > 0) return null;
      return {
        tool: "logWorkout",
        summary: `${sessionKcal} kcal burned (today's workout is already logged)`,
        delta: { caloriesBurned: sessionKcal },
      };
    }
    const delta: AnalyticsDelta = { workoutsCompleted: workout.workoutsCompleted };
    if (sessionKcal != null) {
      delta.caloriesBurned = sessionKcal;
    }
    const summary =
      sessionKcal != null
        ? workout.workoutsCompleted > 1
          ? `${workout.workoutsCompleted} workout(s), ${sessionKcal} kcal burned`
          : `1 workout · ${sessionKcal} kcal`
        : `${workout.workoutsCompleted} workout(s)`;
    return {
      tool: "logWorkout",
      summary,
      delta,
      ...(workout.explicitCount === true ? {} : { oncePerDay: true }),
    };
  }
  return null;
}

async function loadDailyLogContext(userId: string): Promise<{
  currentWorkouts: number;
  currentBurned: number;
  currentWater: number;
  weightKg: number | null;
  plan: WorkoutPlanForBurn | null;
}> {
  const admin = createAdminSupabaseClient();
  const [{ data: profile }, { data: planRow }] = await Promise.all([
    admin
      .from("profiles")
      .select("timezone, weight_kg")
      .eq("id", userId)
      .maybeSingle(),
    admin
      .from("chat_messages")
      .select("payload")
      .eq("user_id", userId)
      .eq("coach_id", "alex")
      .eq("sender", "coach")
      .eq("message_type", "workout_plan")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  const timezone =
    typeof profile?.timezone === "string" && profile.timezone.trim()
      ? profile.timezone
      : "UTC";
  const today = localTodayDate(timezone);
  const { data: row } = await admin
    .from("analytics_daily")
    .select("workouts_completed, calories_burned, water_liters")
    .eq("user_id", userId)
    .eq("entry_date", today)
    .maybeSingle();
  const weightRaw = resolveWeightKg(profile ?? {});
  return {
    currentWorkouts: Number(row?.workouts_completed) || 0,
    currentBurned: Number(row?.calories_burned) || 0,
    currentWater: Number(row?.water_liters) || 0,
    weightKg: weightRaw != null && weightRaw >= 40 ? Number(weightRaw) : null,
    plan: planFromPayload(planRow?.payload),
  };
}

export async function maybeQueueCoachLogConfirmation(input: {
  userId: string;
  coach: CoachId;
  userMessage: string;
  assistantText?: string;
  previousAssistantMessage?: string;
  alreadyConfirming?: boolean;
  /** Parsed from the coach's ⟦log:…⟧ marker, if it wrote one. */
  modelSignal?: CoachLogSignal | null;
}): Promise<{
  confirmation?: ChatConfirmationPayload;
  truths: ActionTruthRecord[];
}> {
  if (input.alreadyConfirming) return { truths: [] };
  if (input.coach !== "alex" && input.coach !== "maya") return { truths: [] };
  const modelSignal = input.modelSignal ?? null;
  if (
    input.coach === "alex" &&
    modelSignal?.kind !== "workout" &&
    !looksLikeWorkoutCompletion(input.userMessage)
  ) {
    return { truths: [] };
  }

  let sessionKcal: number | null = null;
  let currentWorkouts = 0;
  let currentBurned = 0;
  let currentWater = 0;
  try {
    const ctx = await loadDailyLogContext(input.userId);
    currentWorkouts = ctx.currentWorkouts;
    currentBurned = ctx.currentBurned;
    currentWater = ctx.currentWater;
    if (input.coach === "alex") {
      sessionKcal =
        parseCaloriesBurnedFromText(input.assistantText ?? "") ??
        estimateCaloriesFromWorkoutPlan(
          ctx.plan,
          ctx.weightKg,
          input.userMessage,
        );
    }
  } catch {
    if (input.coach === "alex") {
      sessionKcal = parseCaloriesBurnedFromText(input.assistantText ?? "");
    }
  }

  const spec = patchForCoachChatLog(input.coach, input.userMessage, {
    currentWorkouts,
    currentBurned,
    currentWater,
    sessionKcal,
    previousAssistant: input.previousAssistantMessage,
    modelSignal,
  });
  if (!spec) return { truths: [] };

  const pendingPayload = {
    summary: spec.summary,
    delta: spec.delta,
    ...(spec.oncePerDay ? { workoutOncePerDay: true } : {}),
  };
  const { pendingId, status } = await createPendingAnalyticsCard({
    userId: input.userId,
    coachId: input.coach,
    source: "chat",
    payload: pendingPayload,
  });
  // The same workout was already saved a moment ago: say so, never ask again.
  const alreadySaved = status === "confirmed";

  return {
    // Full card for water and workouts alike, so it knows its kind.
    confirmation: confirmationCardFromPending(pendingId, pendingPayload, undefined, status),
    truths: [
      {
        status: alreadySaved ? "SUCCEEDED" : "PENDING_CONFIRMATION",
        tool: spec.tool,
        message: alreadySaved ? "Already saved" : "Awaiting user confirmation",
        data: { pendingId, saved: alreadySaved, ...spec.delta },
      },
    ],
  };
}
