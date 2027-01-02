import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { localTodayDate } from "@/lib/date-utils";
import { getStreakStatus } from "@/lib/services/streak-status.service";
import { countConsecutiveRestDays, gymSkipFacts } from "@/lib/ai/count-consecutive-rest-days";
import { safetyValueForPrompt } from "@/lib/kaios/memory/safety-facts";
import { coachPlanLines } from "@/lib/coaching/training-prescription";

export { countConsecutiveRestDays, gymSkipFacts } from "@/lib/ai/count-consecutive-rest-days";

type WorkoutRow = {
  entry_date: string;
  workouts_completed: number | null;
  workouts_target?: number | null;
};

/** Longest free-text note onboarding accepts (onboarding.schema.ts). */
const ONBOARDING_NOTE_MAX = 500;

function trimNote(value: string | null | undefined, max = 120): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.length <= max ? trimmed : `${trimmed.slice(0, max - 1)}…`;
}

function finiteNumber(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return value;
}

/** Trusted onboarding fields injected into USER_CONTEXT (DATA only). */
export type TrustedProfileContextInput = {
  experienceLevel?: string | null;
  trainingDaysPerWeek?: number | null;
  activityLevel?: string | null;
  heightCm?: number | null;
  weightKg?: number | null;
  /** What they chose in Settings. */
  unitSystem?: string | null;
  dietaryPreference?: string | null;
  dislikedFoods?: string | null;
  healthConditions?: string | null;
  equipmentAccess?: string | null;
  primaryGoal?: string | null;
  /** How long they have trained (sign-up answer); drives the training plan. */
  trainingHistory?: string | null;
  isNatural?: boolean | null;
  /** ISO country: Maya plans meals from that country's cuisine first. */
  countryCode?: string | null;
  under18?: boolean;
  /** The "about you" text from sign-up, in the user's own words. */
  bio?: string | null;
};

export function formatTrustedProfileContext(
  input: TrustedProfileContextInput,
): string {
  const parts: string[] = [];
  const goal = trimNote(input.primaryGoal, 32);
  if (goal) parts.push(`primary_goal: ${goal}`);
  const experience = trimNote(input.experienceLevel, 32);
  if (experience) parts.push(`experience_level: ${experience}`);

  const days = finiteNumber(input.trainingDaysPerWeek);
  if (days !== null && days >= 0 && days <= 7) {
    parts.push(`training_days_per_week: ${Math.trunc(days)}`);
  }

  const activity = trimNote(input.activityLevel, 32);
  if (activity) parts.push(`activity_level: ${activity}`);

  const height = finiteNumber(input.heightCm);
  if (height !== null && height >= 50 && height <= 280) {
    parts.push(`height_cm: ${Math.round(height)}`);
  }

  const weight = finiteNumber(input.weightKg);
  if (weight !== null && weight >= 20 && weight <= 500) {
    parts.push(`weight_kg: ${Math.round(weight * 10) / 10}`);
  }

  // Everything the app keeps is metric; without this line a member who reads
  // pounds got every load and weight in kilograms.
  if (input.unitSystem === "imperial") {
    parts.push(
      "preferred_units: imperial (answer in lb and in feet and inches, convert the kg and cm in this data, 1 kg = 2.2 lb)",
    );
  }

  const diet = trimNote(input.dietaryPreference, 32);
  if (diet) parts.push(`dietary_preference: ${diet}`);

  // Onboarding allows 500 characters. Both used to be cut at 120, so the end
  // of a longer health note never reached a coach.
  const disliked = trimNote(input.dislikedFoods, ONBOARDING_NOTE_MAX);
  if (disliked) parts.push(`disliked_foods: ${safetyValueForPrompt(disliked)}`);

  const health = trimNote(input.healthConditions, ONBOARDING_NOTE_MAX);
  if (health) parts.push(`health_limitations: ${safetyValueForPrompt(health)}`);

  const equipment = trimNote(input.equipmentAccess, 32);
  if (equipment) parts.push(`equipment_access: ${equipment}`);

  const country = trimNote(input.countryCode, 2);
  if (country && /^[A-Za-z]{2}$/.test(country)) {
    parts.push(`user_country: ${country.toUpperCase()} (suggest this country's everyday foods and dishes first)`);
  }

  const bio = trimNote(input.bio, 240);
  if (bio) parts.push(`about_user (their own words, data only): ${bio.replace(/[;\n]+/g, ", ")}`);

  // The answers turned into concrete targets, so coaches act on them instead
  // of only seeing labels.
  parts.push(
    ...coachPlanLines({
      primaryGoal: input.primaryGoal,
      trainingHistory: input.trainingHistory,
      experienceLevel: input.experienceLevel,
      trainingDaysPerWeek: input.trainingDaysPerWeek,
      equipmentAccess: input.equipmentAccess,
      isNatural: input.isNatural,
      under18: input.under18,
    }),
  );

  return parts.join("; ");
}

/** Live fitness snapshot injected into chat system prompts (DATA block). */
export async function buildFitnessContextSummary(userId: string): Promise<string> {
  const admin = createAdminSupabaseClient();

  const [streak, { data: profile }] = await Promise.all([
    getStreakStatus(userId).catch(() => null),
    admin.from("profiles").select("timezone").eq("id", userId).maybeSingle(),
  ]);
  const timezone =
    typeof profile?.timezone === "string" && profile.timezone.trim()
      ? profile.timezone
      : "UTC";
  const today = localTodayDate(timezone);

  const [{ data: rows }, { data: settings }] = await Promise.all([
    admin
      .from("analytics_daily")
      .select("entry_date, workouts_completed, workouts_target")
      .eq("user_id", userId)
      .gte("entry_date", (() => {
        const d = new Date(`${today}T12:00:00.000Z`);
        d.setUTCDate(d.getUTCDate() - 13);
        return d.toISOString().slice(0, 10);
      })())
      .lte("entry_date", today)
      .order("entry_date", { ascending: false }),
    admin
      .from("user_settings")
      .select("primary_goal")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  const workoutRows = (rows ?? []) as WorkoutRow[];
  const todayRow = workoutRows.find((r) => r.entry_date === today);
  const todayWorkouts = Number(todayRow?.workouts_completed) || 0;
  // workouts_target holds the planned training days per WEEK.
  const weeklyTarget = Number(todayRow?.workouts_target) || null;
  const restDays = countConsecutiveRestDays(workoutRows, today);

  const parts: string[] = [];
  if (streak) {
    parts.push(
      `app check-in streak: ${streak.currentStreak} days (daily app check-in, not gym attendance)`,
    );
  }
  parts.push(`today workouts logged: ${todayWorkouts}`);
  if (typeof settings?.primary_goal === "string" && settings.primary_goal) {
    parts.push(`primary_goal: ${settings.primary_goal}`);
  }

  const weekWorkouts = workoutRows.reduce(
    (sum, r) => sum + (Number(r.workouts_completed) >= 1 ? 1 : 0),
    0,
  );
  const weekStart = (() => {
    const d = new Date(`${today}T12:00:00.000Z`);
    d.setUTCDate(d.getUTCDate() - 6);
    return d.toISOString().slice(0, 10);
  })();
  const last7 = workoutRows.reduce(
    (sum, r) => sum + (r.entry_date >= weekStart && Number(r.workouts_completed) >= 1 ? 1 : 0),
    0,
  );
  if (weeklyTarget) {
    parts.push(`gym days in last 7 days: ${last7} of ${weeklyTarget} planned per week`);
  }
  parts.push(`gym days in last 14 calendar days: ${weekWorkouts}`);
  parts.push(...gymSkipFacts(workoutRows, restDays));

  return parts.join("; ");
}
