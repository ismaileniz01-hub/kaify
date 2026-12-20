import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { Json } from "@/lib/types/database.types";

export type AnalyticsDailyRow = {
  entry_date: string;
  weight_kg: number | null;
  calories_consumed: number;
  calories_burned: number;
  maintenance_calorie_goal: number | null;
  calorie_goal: number;
  workouts_completed: number;
  workouts_target: number;
  water_liters: number;
  water_goal_liters: number;
  steps: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  protein_goal_g: number;
  carbs_goal_g: number;
  fat_goal_g: number;
};

export type HealthStepRow = {
  entry_date: string;
  steps: number;
};

export type MealTotalsRow = {
  calories_consumed: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
};

/**
 * K-043: a failed read must not look like "no data". Callers used to get
 * null / [] / "UTC" on a database error and built zeros or defaults from it
 * (and could write them back). Reads now throw; the request fails instead.
 */
export class AnalyticsReadError extends Error {
  readonly code?: string;
  constructor(fn: string, error: { message: string; code?: string }) {
    super(`[analytics-read] ${fn}: ${error.message}`);
    this.name = "AnalyticsReadError";
    this.code = error.code;
  }
}

function readError(fn: string, error: { message: string; code?: string }): AnalyticsReadError {
  return new AnalyticsReadError(fn, error);
}

/** User-scoped reads (RLS). */
export async function createAnalyticsReadClient(): Promise<SupabaseClient> {
  return createServerSupabaseClient() as unknown as SupabaseClient;
}

/** Admin reads for cross-table aggregation. */
export function createAnalyticsAdminReadClient(): SupabaseClient {
  return createAdminSupabaseClient() as unknown as SupabaseClient;
}

export async function readAnalyticsDailyRow(
  client: SupabaseClient,
  userId: string,
  entryDate: string,
): Promise<AnalyticsDailyRow | null> {
  const { data, error } = await client
    .from("analytics_daily")
    .select("*")
    .eq("user_id", userId)
    .eq("entry_date", entryDate)
    .maybeSingle();
  if (error) throw readError("readAnalyticsDailyRow", error);
  return (data as AnalyticsDailyRow | null) ?? null;
}

export async function readHealthStepsRange(
  client: SupabaseClient,
  userId: string,
  weekStart: string,
  today: string,
): Promise<HealthStepRow[]> {
  const { data, error } = await client
    .from("health_steps")
    .select("entry_date, steps")
    .eq("user_id", userId)
    .gte("entry_date", weekStart)
    .lte("entry_date", today)
    .order("entry_date", { ascending: true });
  if (error) throw readError("readHealthStepsRange", error);
  return (data as HealthStepRow[]) ?? [];
}

export async function readPreviousWeightKg(
  client: SupabaseClient,
  userId: string,
  beforeDate: string,
): Promise<number | null> {
  const { data, error } = await client
    .from("analytics_daily")
    .select("weight_kg")
    .eq("user_id", userId)
    .not("weight_kg", "is", null)
    .lt("entry_date", beforeDate)
    .order("entry_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw readError("readPreviousWeightKg", error);
  return data?.weight_kg != null ? Number(data.weight_kg) : null;
}

/** Most recent logged weight on or before today (new days keep the last weigh-in). */
export async function readLatestWeightKg(
  client: SupabaseClient,
  userId: string,
  onOrBeforeDate: string,
): Promise<number | null> {
  const { data, error } = await client
    .from("analytics_daily")
    .select("weight_kg")
    .eq("user_id", userId)
    .not("weight_kg", "is", null)
    .lte("entry_date", onOrBeforeDate)
    .order("entry_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw readError("readLatestWeightKg", error);
  return data?.weight_kg != null ? Number(data.weight_kg) : null;
}

export async function readLatestGoalRow(
  client: SupabaseClient,
  userId: string,
  onOrBeforeDate: string,
): Promise<{
  maintenance_calorie_goal?: number | null;
  calorie_goal: number;
  workouts_target: number;
  water_goal_liters: number;
  protein_goal_g: number;
  carbs_goal_g: number;
  fat_goal_g: number;
} | null> {
  const withMaintenance = await client
    .from("analytics_daily")
    .select(
      "maintenance_calorie_goal, calorie_goal, workouts_target, water_goal_liters, protein_goal_g, carbs_goal_g, fat_goal_g",
    )
    .eq("user_id", userId)
    .lte("entry_date", onOrBeforeDate)
    .order("entry_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!withMaintenance.error) return withMaintenance.data;

  // Preserve goal lookup while PostgREST still exposes the pre-migration
  // analytics_daily shape during a rolling deploy.
  const { data, error } = await client
    .from("analytics_daily")
    .select(
      "calorie_goal, workouts_target, water_goal_liters, protein_goal_g, carbs_goal_g, fat_goal_g",
    )
    .eq("user_id", userId)
    .lte("entry_date", onOrBeforeDate)
    .order("entry_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw readError("readLatestGoalRow", error);
  return data;
}

export async function readProfileWeightKg(
  client: SupabaseClient,
  userId: string,
): Promise<number | null> {
  const { data, error } = await client
    .from("profiles")
    .select("weight_kg")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw readError("readProfileWeightKg", error);
  const n = Number(data?.weight_kg);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export async function readWeeklyAnalyticsSummary(
  client: SupabaseClient,
  userId: string,
  weekStart: string,
  today: string,
) {
  const withMaintenance = await client
    .from("analytics_daily")
    .select(
      "entry_date, calories_consumed, calories_burned, calorie_goal, maintenance_calorie_goal, protein_g, carbs_g, fat_g, protein_goal_g, workouts_completed, water_liters, water_goal_liters",
    )
    .eq("user_id", userId)
    .gte("entry_date", weekStart)
    .lte("entry_date", today);
  if (!withMaintenance.error) return withMaintenance.data ?? [];

  const { data, error } = await client
    .from("analytics_daily")
    .select(
      "entry_date, calories_consumed, calories_burned, calorie_goal, protein_g, carbs_g, fat_g, protein_goal_g, workouts_completed, water_liters, water_goal_liters",
    )
    .eq("user_id", userId)
    .gte("entry_date", weekStart)
    .lte("entry_date", today);
  if (error) throw readError("readWeeklyAnalyticsSummary", error);
  return data ?? [];
}

export async function readNutritionRecommendationProfile(
  client: SupabaseClient,
  userId: string,
): Promise<{
  gender: string | null;
  birthDate: string | null;
  heightCm: number | null;
  weightKg: number | null;
  activityLevel: string | null;
  trainingDaysPerWeek: number | null;
  experienceLevel?: string | null;
  primaryGoal: string | null;
} | null> {
  const [profile, settings] = await Promise.all([
    client
      .from("profiles")
      .select(
        "gender, birth_date, height_cm, weight_kg, activity_level, training_days_per_week, experience_level",
      )
      .eq("id", userId)
      .maybeSingle(),
    client
      .from("user_settings")
      .select("primary_goal")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);
  if (profile.error) throw readError("readNutritionRecommendationProfile", profile.error);
  if (settings.error) throw readError("readNutritionRecommendationProfile", settings.error);
  if (!profile.data) return null;
  return {
    gender: profile.data.gender,
    birthDate: profile.data.birth_date,
    heightCm: profile.data.height_cm,
    weightKg: profile.data.weight_kg,
    activityLevel: profile.data.activity_level,
    trainingDaysPerWeek: profile.data.training_days_per_week,
    experienceLevel: profile.data.experience_level ?? null,
    primaryGoal: settings.data?.primary_goal ?? null,
  };
}

export async function readMayaAnalysisMessages(
  client: SupabaseClient,
  userId: string,
  startIso: string,
  endIso: string,
) {
  const { data, error } = await client
    .from("chat_messages")
    .select("payload, created_at")
    .eq("user_id", userId)
    .eq("coach_id", "maya")
    .eq("sender", "coach")
    .eq("message_type", "analysis")
    .gte("created_at", startIso)
    .lt("created_at", endIso);
  if (error) throw readError("readMayaAnalysisMessages", error);
  return data ?? [];
}

export async function readLeoAnalysisMessages(
  client: SupabaseClient,
  userId: string,
  weekStart: string,
  today: string,
) {
  const { data, error } = await client
    .from("chat_messages")
    .select("payload")
    .eq("user_id", userId)
    .eq("coach_id", "leo")
    .eq("sender", "coach")
    // Body scans are stored as "score" (analysis.service); "analysis" is kept
    // for older rows. Reading only "analysis" left bodyScore at 0 (K-097).
    .in("message_type", ["score", "analysis"])
    .gte("created_at", `${weekStart}T00:00:00.000Z`)
    .lt("created_at", `${today}T23:59:59.999Z`);
  if (error) throw readError("readLeoAnalysisMessages", error);
  return data ?? [];
}

export async function readMealTotalsRow(
  client: SupabaseClient,
  userId: string,
  entryDate: string,
): Promise<MealTotalsRow | null> {
  const { data, error } = await client
    .from("analytics_daily")
    .select("calories_consumed, protein_g, carbs_g, fat_g")
    .eq("user_id", userId)
    .eq("entry_date", entryDate)
    .maybeSingle();
  if (error) throw readError("readMealTotalsRow", error);
  return (data as MealTotalsRow | null) ?? null;
}

export async function readUserTimezone(
  client: SupabaseClient,
  userId: string,
): Promise<string> {
  const { data, error } = await client
    .from("profiles")
    .select("timezone")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw readError("readUserTimezone", error);
  return data?.timezone ?? "UTC";
}

export type { Json };
