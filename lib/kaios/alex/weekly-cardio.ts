/**
 * Fat-loss and recomposition programs need 2 cardio sessions a week (HIIT or
 * steady, the user picks) plus a daily step goal. Capsules teach Alex; this
 * helper fills in what the model skipped. Decision: Ismail, Dec 17 2026
 * (replaces the old "30 min Zone 2 after every day" rule).
 */

import { serverCopy } from "@/lib/i18n/server-copy";
import { isCoachRetryLine } from "@/lib/kaios/coach-retry";
import {
  extractWorkoutDays,
  parseWorkoutDaysFromSpeech,
  type PlanDay,
  type PlanExercise,
} from "@/lib/kaios/plan-speech";
import type { CoachId, Intent } from "@/lib/kaios/routing/intent";

export const WEEKLY_CARDIO_SESSIONS = 2;

const CARDIO_GOALS = new Set([
  "lose_weight",
  "fat_loss",
  "cut",
  "recomposition",
  "recomp",
]);

// Strength rows ("dumbbell row"), crunches and farmer's walks are not cardio.
const CARDIO_NAME_RE =
  /cardio|kardiyo|\bwalk(ing)?\b|bike|cycling|\bcycle\b|rower|rowing\s*machine|\brun(ning)?\b|\bjog|hiit|zone\s*2|koşu|kosu|yürüyüş|yuruyus|bisiklet|ip\s*atlama|jump\s*rope|elliptical|eliptik/i;
const NOT_CARDIO_RE = /farmer|suitcase|lunge/i;

const INJURY_DAY_RE = /injury|rehab|yaralanma|sakatl[ıi]k|fizyo|physio/i;

const LEG_DAY_RE =
  /\bleg|legs\b|lower|bacak|alt\s*v[üu]cut|squat|lunge|deadlift|leg\s*press|quad|hamstring|glute|kal[çc]a|baldır|baldir|calf/i;

const SPEECH_LINE: Record<string, string> = {
  tr: "Haftada 2 kardiyo: 15 dk HIIT ya da 30-40 dk tempolu yürüyüş/bisiklet, sen seç. Günlük adım hedefi: ortalamanın 2-3 bin üstü (8-10 bin).",
  en: "Cardio twice a week: 15 min HIIT or 30-40 min brisk incline walk or bike, your pick. Daily steps: 2-3k above your usual, toward 8-10k.",
};

export function parsePrimaryGoalFromUserState(
  userState?: string | null,
): string | null {
  const match = userState?.match(/\bprimary_goal:\s*([a-z_]+)/i);
  return match?.[1]?.toLowerCase() ?? null;
}

export function goalNeedsWeeklyCardio(goal?: string | null): boolean {
  const normalized = (goal ?? "").trim().toLowerCase().replace(/-/g, "_");
  return CARDIO_GOALS.has(normalized);
}

export function weeklyCardioExercise(locale: string): PlanExercise {
  const tr = locale.trim().toLowerCase().startsWith("tr");
  return {
    name: tr
      ? "Kardiyo (HIIT ya da tempolu)"
      : (serverCopy(locale, "alex.cardio_name") ?? "Cardio (HIIT or steady)"),
    sets: 1,
    reps: "15-40min",
    notes: tr
      ? "15 dk HIIT ya da 30-40 dk yokuş yürüyüş/bisiklet, sen seç"
      : (serverCopy(locale, "alex.cardio_note") ?? "15 min HIIT or 30-40 min incline walk/bike, your pick"),
  };
}

export function speechMentionsWeeklyCardio(text: string): boolean {
  return /(haftada\s*(2|iki)|2\s*kardiyo|iki\s*kardiyo|twice\s+a\s+week|2\s*(x|times)\s*(a|per)\s*week|2\s*cardio)/i.test(
    text,
  );
}

function localePrefix(locale: string): string {
  const prefix = locale.trim().toLowerCase().split(/[-_]/)[0] ?? "en";
  return prefix in SPEECH_LINE ? prefix : "";
}

function weeklyCardioSpeechLine(locale: string): string {
  return SPEECH_LINE[localePrefix(locale)] ?? serverCopy(locale, "alex.cardio") ?? SPEECH_LINE.en!;
}

function isCardioExercise(exercise: PlanExercise): boolean {
  const name = exercise.name ?? "";
  if (NOT_CARDIO_RE.test(name)) return false;
  return CARDIO_NAME_RE.test(`${name} ${exercise.notes ?? ""}`);
}

function dayLabelBlob(day: PlanDay): string {
  return [day.dayKey, day.day, day.name, day.title, day.focus, day.focusKey]
    .filter((value): value is string => typeof value === "string")
    .join(" ");
}

function isInjuryDay(day: PlanDay): boolean {
  return INJURY_DAY_RE.test(dayLabelBlob(day));
}

function isLegDay(day: PlanDay): boolean {
  const lifts = (day.exercises ?? [])
    .filter((exercise) => !isCardioExercise(exercise))
    .map((exercise) => exercise.name ?? "")
    .join(" ");
  return LEG_DAY_RE.test(`${dayLabelBlob(day)} ${lifts}`);
}

function hasCardio(day: PlanDay): boolean {
  return (day.exercises ?? []).some(isCardioExercise);
}

/**
 * Adds a cardio item to training days until the week holds 2 cardio sessions.
 * Prefers non-leg days that are not followed by a leg day (no HIIT before
 * legs); skips injury days; never touches cardio the model already wrote.
 */
export function withWeeklyCardio(
  days: PlanDay[],
  locale: string,
): { days: PlanDay[]; patched: boolean } {
  const existing = days.filter(hasCardio).length;
  let missing = Math.max(0, WEEKLY_CARDIO_SESSIONS - existing);
  if (missing === 0) return { days, patched: false };

  const candidates = days
    .map((day, index) => ({ day, index }))
    .filter(({ day }) => !isInjuryDay(day) && !hasCardio(day));
  const score = ({ day, index }: { day: PlanDay; index: number }): number => {
    const next = days[(index + 1) % days.length];
    let s = 0;
    if (isLegDay(day)) s += 2;
    if (days.length > 1 && next && isLegDay(next)) s += 1;
    return s;
  };
  const ordered = [...candidates].sort(
    (a, b) => score(a) - score(b) || a.index - b.index,
  );
  const pick = new Set<number>();
  for (const candidate of ordered) {
    if (missing === 0) break;
    pick.add(candidate.index);
    missing -= 1;
  }
  if (pick.size === 0) return { days, patched: false };

  const cardio = weeklyCardioExercise(locale);
  const next = days.map((day, index) =>
    pick.has(index)
      ? { ...day, exercises: [...(day.exercises ?? []), { ...cardio }] }
      : day,
  );
  return { days: next, patched: true };
}

function daysFromEnvelope(envelope: { message: string; ui?: unknown }): PlanDay[] {
  const fromUi = extractWorkoutDays(envelope.ui);
  if (fromUi.length > 0) return fromUi;
  return parseWorkoutDaysFromSpeech(envelope.message);
}

function withPatchedDays(ui: unknown, days: PlanDay[]): Record<string, unknown> {
  const rec =
    ui && typeof ui === "object" && !Array.isArray(ui)
      ? { ...(ui as Record<string, unknown>) }
      : {};
  if (rec.cardType == null) rec.cardType = "workout_plan";
  rec.days = days;
  return rec;
}

export function ensureAlexWeeklyCardio<
  T extends { message: string; ui?: unknown },
>(input: {
  coachId: CoachId | string;
  intent?: Intent | string;
  locale: string;
  userState?: string;
  envelope: T;
}): T {
  if (input.coachId !== "alex") return input.envelope;
  if (input.intent !== "programming") return input.envelope;
  if (isCoachRetryLine(input.envelope.message)) return input.envelope;
  if (!goalNeedsWeeklyCardio(parsePrimaryGoalFromUserState(input.userState))) {
    return input.envelope;
  }

  const sourceDays = daysFromEnvelope(input.envelope);
  if (sourceDays.length === 0) return input.envelope;

  const { days, patched } = withWeeklyCardio(sourceDays, input.locale);
  const message = speechMentionsWeeklyCardio(input.envelope.message)
    ? input.envelope.message
    : `${input.envelope.message.trim()}\n\n${weeklyCardioSpeechLine(input.locale)}`;

  if (!patched) {
    return message === input.envelope.message
      ? input.envelope
      : { ...input.envelope, message };
  }
  return {
    ...input.envelope,
    message,
    ui: withPatchedDays(input.envelope.ui, days),
  };
}
