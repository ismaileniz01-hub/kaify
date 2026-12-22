import { localTodayDate } from "@/lib/date-utils";
import { maxStepsByDate, type StepSource } from "@/lib/health/step-merge";
import { cached } from "@/lib/cache";
import { CacheKeys, CacheTTL } from "@/lib/cache/keys";
import type { Json } from "@/lib/types/database.types";
import {
  createAnalyticsAdminReadClient,
  createAnalyticsReadClient,
  readAnalyticsDailyRow,
  readHealthStepsRange,
  readLeoAnalysisMessages,
  readPreviousWeightKg,
  readLatestWeightKg,
  readLatestGoalRow,
  readNutritionRecommendationProfile,
  readProfileWeightKg,
  readUserTimezone,
  readWeeklyAnalyticsSummary,
  type AnalyticsDailyRow,
} from "@/lib/repositories/analytics-read.repository";
import {
  invalidateAnalyticsUserCache,
  writeAnalyticsDailyPatch,
  writeProfileWeight,
  writeAnalyticsMealIncrement,
  writeAnalyticsWorkoutIncrement,
  writeHealthStepsBatch,
} from "@/lib/repositories/analytics-write.repository";
import {
  hydrateTodaySnapshot,
  localCalendarWeekKeys,
  localDateKeysEnding,
  sumWeekWorkouts,
} from "@/lib/analytics/hydrate-today";
import {
  ADULT_AGE,
  ageOnDate,
  macroGoalsFor,
  recommendOnboardingNutrition,
} from "@/lib/nutrition/onboarding-recommendation";
import {
  ACTIVITY_LEVELS,
  GENDERS,
  type ActivityLevel,
  type Gender,
} from "@/lib/validations/onboarding.schema";
import {
  PRIMARY_GOALS,
  type PrimaryGoal,
} from "@/lib/validations/goals.schema";
import { emitFirstActivation } from "@/lib/events/product";
import { logger } from "@/lib/logger";
export type AnalyticsDailyDTO = {
  entryDate: string;
  weightKg: number | null;
  caloriesConsumed: number;
  caloriesBurned: number;
  maintenanceCalories: number | null;
  calorieGoal: number;
  workoutsCompleted: number;
  workoutsTarget: number;
  waterLiters: number;
  waterGoalLiters: number;
  steps: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  proteinGoalG: number;
  carbsGoalG: number;
  fatGoalG: number;
};

export type WeeklyStepsDTO = {
  date: string;
  steps: number;
}[];

export type CalorieDayDTO = {
  date: string;
  caloriesConsumed: number;
  /** Logged workout calories only. */
  caloriesBurned: number;
  calorieGoal: number;
  maintenanceCalories: number;
  foodLogged: boolean;
  workoutsCompleted: number;
  waterLiters: number;
  waterGoalLiters: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
};

export type WeeklyFitnessScoreDTO = {
  foodScore: number;
  bodyScore: number;
  combinedScore: number;
  foodDaysLogged: number;
  bodyScansCount: number;
  weeklyGoalPercent: number;
};

export type AnalyticsBundleDTO = {
  today: AnalyticsDailyDTO;
  weeklySteps: WeeklyStepsDTO;
  calorieHistory: CalorieDayDTO[];
  /**
   * The last 60 days, oldest first: the month view shows the latest 30, and
   * the 30 before them are what the month is compared with.
   */
  monthHistory?: CalorieDayDTO[];
  weightTrendKg: number | null;
  /** The user's primary goal, so the UI can tell whether a weight change is good news. */
  primaryGoal?: PrimaryGoal | null;
  weeklyScore: WeeklyFitnessScoreDTO;
  weekWorkoutsCompleted: number;
};

type AnalyticsRow = AnalyticsDailyRow;

async function invalidateAnalyticsCache(userId: string): Promise<void> {
  await invalidateAnalyticsUserCache(userId);
}

async function resolveUserTimezone(userId: string): Promise<string> {
  const admin = createAnalyticsAdminReadClient();
  return readUserTimezone(admin, userId);
}
function mapRow(row: AnalyticsRow): AnalyticsDailyDTO {
  return {
    entryDate: row.entry_date,
    weightKg: row.weight_kg,
    caloriesConsumed: row.calories_consumed,
    caloriesBurned: row.calories_burned,
    maintenanceCalories: row.maintenance_calorie_goal ?? null,
    calorieGoal: row.calorie_goal,
    workoutsCompleted: Number(row.workouts_completed),
    workoutsTarget: row.workouts_target,
    waterLiters: Number(row.water_liters),
    waterGoalLiters: Number(row.water_goal_liters),
    steps: row.steps,
    proteinG: row.protein_g,
    carbsG: row.carbs_g,
    fatG: row.fat_g,
    proteinGoalG: row.protein_goal_g,
    carbsGoalG: row.carbs_goal_g,
    fatGoalG: row.fat_goal_g,
  };
}

function defaultToday(entryDate?: string): AnalyticsDailyDTO {
  const today = entryDate ?? new Date().toISOString().slice(0, 10);
  return {
    entryDate: today,
    weightKg: null,
    caloriesConsumed: 0,
    caloriesBurned: 0,
    maintenanceCalories: null,
    calorieGoal: 2100,
    workoutsCompleted: 0,
    workoutsTarget: 5,
    waterLiters: 0,
    waterGoalLiters: 2.5,
    steps: 0,
    proteinG: 0,
    carbsG: 0,
    fatG: 0,
    proteinGoalG: 150,
    carbsGoalG: 250,
    fatGoalG: 65,
  };
}

function derivedMaintenanceCalories(
  profile: Awaited<ReturnType<typeof readNutritionRecommendationProfile>>,
  today: string,
): number | null {
  if (
    !profile?.birthDate ||
    profile.heightCm == null ||
    profile.weightKg == null ||
    !GENDERS.includes(profile.gender as Gender) ||
    !ACTIVITY_LEVELS.includes(profile.activityLevel as ActivityLevel)
  ) {
    return null;
  }
  const primaryGoal = PRIMARY_GOALS.includes(profile.primaryGoal as PrimaryGoal)
    ? (profile.primaryGoal as PrimaryGoal)
    : "stay_fit";
  return recommendOnboardingNutrition(
    {
      gender: profile.gender as Gender,
      birthDate: profile.birthDate,
      heightCm: Number(profile.heightCm),
      weightKg: Number(profile.weightKg),
      activityLevel: profile.activityLevel as ActivityLevel,
      trainingDaysPerWeek: Number(profile.trainingDaysPerWeek) || 0,
      primaryGoal,
    },
    new Date(`${today}T12:00:00.000Z`),
  ).maintenanceCalories;
}

function extractBodyScoreFromPayload(payload: Json | null): number | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const analysis = (payload as Record<string, unknown>).analysis;
  if (!analysis || typeof analysis !== "object" || Array.isArray(analysis)) return null;
  const row = analysis as Record<string, unknown>;
  const score = Number(row.overall_score ?? row.overallScore);
  if (!Number.isFinite(score) || score <= 0) return null;
  return Math.min(100, Math.max(0, Math.round(score)));
}

type WeeklyGoalRow = {
  calorie_goal?: number | string | null;
  calories_consumed?: number | string | null;
  workouts_completed?: number | string | null;
};

/**
 * Weekly goal progress: half calorie adherence on the days food was logged,
 * half workout days against the user's own weekly training target. The old
 * formula wanted 5 workouts per day, so a perfect week capped near 60% (K-097).
 */
export function computeWeeklyGoalPercent(
  rows: readonly WeeklyGoalRow[],
  trainingDaysPerWeek: number | null | undefined,
): number {
  let calorieDays = 0;
  let caloriePctSum = 0;
  let workoutDays = 0;
  for (const row of rows) {
    const calGoal = Number(row.calorie_goal) || 2100;
    const cal = Number(row.calories_consumed) || 0;
    if (cal > 0) {
      calorieDays += 1;
      caloriePctSum += Math.min(100, (cal / calGoal) * 100);
    }
    if ((Number(row.workouts_completed) || 0) > 0) workoutDays += 1;
  }
  if (calorieDays === 0 && workoutDays === 0) return 0;
  const target = Math.min(7, Math.max(1, Math.round(Number(trainingDaysPerWeek) || 3)));
  const workoutPct = Math.min(100, (workoutDays / target) * 100);
  const caloriePct = calorieDays > 0 ? caloriePctSum / calorieDays : 0;
  return Math.round((caloriePct + workoutPct) / 2);
}

async function computeWeeklyScore(
  userId: string,
  weekStart: string,
  today: string,
  trainingDaysPerWeek: number | null,
): Promise<WeeklyFitnessScoreDTO> {
  const admin = createAnalyticsAdminReadClient();

  const [weekAnalytics, leoMessages] = await Promise.all([
    readWeeklyAnalyticsSummary(admin, userId, weekStart, today),
    readLeoAnalysisMessages(admin, userId, weekStart, today),
  ]);

  let foodDaysLogged = 0;
  let foodDayScoreSum = 0;

  for (const row of weekAnalytics) {
    const calGoal = Number(row.calorie_goal) || 2100;
    const cal = Number(row.calories_consumed) || 0;
    const proteinGoal = Number(row.protein_goal_g) || 150;
    const protein = Number(row.protein_g) || 0;
    const workouts = Number(row.workouts_completed) || 0;

    if (cal <= 0 && protein <= 0 && workouts <= 0) continue;
    foodDaysLogged += 1;

    const calAdherence = calGoal > 0 ? 1 - Math.min(1, Math.abs(cal - calGoal) / calGoal) : 0;
    const proteinAdherence = proteinGoal > 0 ? Math.min(1, protein / proteinGoal) : 0;
    const workoutBonus = Math.min(1, workouts / 2) * 0.2;
    const dayScore = (calAdherence * 0.5 + proteinAdherence * 0.3 + workoutBonus) * 10;
    foodDayScoreSum += dayScore;
  }

  const foodScore =
    foodDaysLogged > 0
      ? Math.round((foodDayScoreSum / foodDaysLogged) * 10) / 10
      : 0;

  const bodyScores: number[] = [];
  for (const msg of leoMessages) {
    const s = extractBodyScoreFromPayload(msg.payload ?? null);
    if (s != null) bodyScores.push(s);
  }

  const bodyScore =
    bodyScores.length > 0
      ? Math.round((bodyScores.reduce((a, b) => a + b, 0) / bodyScores.length) / 10 * 10) / 10
      : 0;

  const combinedScore =
    bodyScores.length > 0 && foodDaysLogged > 0
      ? Math.round(((foodScore + bodyScore) / 2) * 10) / 10
      : foodDaysLogged > 0
        ? foodScore
        : bodyScore;

  return {
    foodScore,
    bodyScore,
    combinedScore,
    foodDaysLogged,
    bodyScansCount: bodyScores.length,
    weeklyGoalPercent: computeWeeklyGoalPercent(weekAnalytics, trainingDaysPerWeek),
  };
}

/** Lightweight today snapshot for the home screen (no weekly score). */
export async function getTodayNutritionSnapshot(userId: string): Promise<AnalyticsDailyDTO> {
  return cached(
    CacheKeys.analyticsToday(userId),
    CacheTTL.analyticsUser,
    () => loadTodayNutritionSnapshot(userId),
  );
}

async function loadTodayNutritionSnapshot(userId: string): Promise<AnalyticsDailyDTO> {
  const readClient = await createAnalyticsReadClient();
  const timezone = await resolveUserTimezone(userId);
  const today = localTodayDate(timezone);

  const [todayRow, lastWeightKg, lastGoalRow, profileWeightKg, todaySteps] =
    await Promise.all([
      readAnalyticsDailyRow(readClient, userId, today),
      readLatestWeightKg(readClient, userId, today),
      readLatestGoalRow(readClient, userId, today),
      readProfileWeightKg(readClient, userId).catch(() => null),
      readHealthStepsRange(readClient, userId, today, today),
    ]);

  const stored = todayRow ? mapRow(todayRow as AnalyticsRow) : defaultToday(today);
  let todayDto = hydrateTodaySnapshot(stored, {
    hasTodayRow: Boolean(todayRow),
    lastWeightKg: lastWeightKg ?? profileWeightKg,
    lastGoals: lastGoalRow
      ? {
          maintenanceCalories: lastGoalRow.maintenance_calorie_goal,
          calorieGoal: lastGoalRow.calorie_goal,
          workoutsTarget: lastGoalRow.workouts_target,
          waterGoalLiters: Number(lastGoalRow.water_goal_liters),
          proteinGoalG: lastGoalRow.protein_goal_g,
          carbsGoalG: lastGoalRow.carbs_goal_g,
          fatGoalG: lastGoalRow.fat_goal_g,
        }
      : null,
  });
  const healthSteps = maxStepsByDate(todaySteps ?? []).get(today) ?? 0;
  if (healthSteps > 0) {
    todayDto = { ...todayDto, steps: healthSteps };
  }
  return todayDto;
}

export async function getAnalyticsBundle(userId: string): Promise<AnalyticsBundleDTO> {
  return cached(
    CacheKeys.analyticsBundle(userId),
    CacheTTL.analyticsUser,
    () => loadAnalyticsBundle(userId),
  );
}

/** Uncached loader — use from HTTP routes wrapped in cachedWithStale. */
export async function loadAnalyticsBundle(userId: string): Promise<AnalyticsBundleDTO> {
  const readClient = await createAnalyticsReadClient();
  const timezone = await resolveUserTimezone(userId);
  const today = localTodayDate(timezone);

  const chartStepDates = localDateKeysEnding(today, 90);
  const lastSevenDates = new Set(localDateKeysEnding(today, 7));
  const calendarWeekDates = localCalendarWeekKeys(today);
  const monthDates = localDateKeysEnding(today, 60);
  const stepStart = chartStepDates[0];
  const weekStart = calendarWeekDates[0];
  // One read covers the calendar week and the last 60 days.
  const historyStart = monthDates[0] < weekStart ? monthDates[0] : weekStart;

  const [todayRow, weekRows, prevWeightKg, weekNutrition, lastWeightKg, lastGoalRow, profileWeightKg, nutritionProfile] =
    await Promise.all([
      readAnalyticsDailyRow(readClient, userId, today),
      readHealthStepsRange(readClient, userId, stepStart, today),
      readPreviousWeightKg(readClient, userId, today),
      readWeeklyAnalyticsSummary(readClient, userId, historyStart, today),
      readLatestWeightKg(readClient, userId, today),
      readLatestGoalRow(readClient, userId, today),
      readProfileWeightKg(readClient, userId).catch(() => null),
      readNutritionRecommendationProfile(readClient, userId).catch(() => null),
    ]);

  const storedDto = todayRow ? mapRow(todayRow as AnalyticsRow) : defaultToday(today);
  let todayDto = hydrateTodaySnapshot(storedDto, {
    hasTodayRow: Boolean(todayRow),
    lastWeightKg: lastWeightKg ?? profileWeightKg,
    lastGoals: lastGoalRow
      ? {
          maintenanceCalories: lastGoalRow.maintenance_calorie_goal,
          calorieGoal: lastGoalRow.calorie_goal,
          workoutsTarget: lastGoalRow.workouts_target,
          waterGoalLiters: Number(lastGoalRow.water_goal_liters),
          proteinGoalG: lastGoalRow.protein_goal_g,
          carbsGoalG: lastGoalRow.carbs_goal_g,
          fatGoalG: lastGoalRow.fat_goal_g,
        }
      : null,
  });
  todayDto = {
    ...todayDto,
    maintenanceCalories:
      todayDto.maintenanceCalories ??
      derivedMaintenanceCalories(nutritionProfile, today),
  };

  const stepsByDate = maxStepsByDate(weekRows ?? []);
  if (stepsByDate.has(today)) {
    todayDto = { ...todayDto, steps: stepsByDate.get(today) ?? 0 };
  }

  const weeklySteps: WeeklyStepsDTO = [];
  for (const key of chartStepDates) {
    if (!lastSevenDates.has(key) && !stepsByDate.has(key)) continue;
    weeklySteps.push({ date: key, steps: stepsByDate.get(key) ?? 0 });
  }

  let weightTrendKg: number | null = null;
  if (todayDto.weightKg != null && prevWeightKg != null) {
    const delta = Number(todayDto.weightKg) - prevWeightKg;
    weightTrendKg = Math.abs(delta) < 0.05 ? 0 : delta;
  }

  const dayFor = (key: string): CalorieDayDTO => {
    const found = weekNutrition.find((r) => r.entry_date === key) as
      | {
          calories_consumed?: number;
          calories_burned?: number;
          calorie_goal?: number;
          maintenance_calorie_goal?: number | null;
          protein_g?: number;
          carbs_g?: number;
          fat_g?: number;
          workouts_completed?: number;
          water_liters?: number;
          water_goal_liters?: number;
        }
      | undefined;
    const caloriesConsumed =
      key === today
        ? Math.max(Number(found?.calories_consumed) || 0, todayDto.caloriesConsumed)
        : Number(found?.calories_consumed) || 0;
    const proteinG =
      key === today
        ? Math.max(Number(found?.protein_g) || 0, todayDto.proteinG)
        : Number(found?.protein_g) || 0;
    const carbsG =
      key === today
        ? Math.max(Number(found?.carbs_g) || 0, todayDto.carbsG)
        : Number(found?.carbs_g) || 0;
    const fatG =
      key === today
        ? Math.max(Number(found?.fat_g) || 0, todayDto.fatG)
        : Number(found?.fat_g) || 0;
    return {
      date: key,
      caloriesConsumed,
      caloriesBurned: Number(found?.calories_burned) || 0,
      calorieGoal: Number(found?.calorie_goal) || todayDto.calorieGoal,
      maintenanceCalories:
        Number(found?.maintenance_calorie_goal) ||
        todayDto.maintenanceCalories ||
        todayDto.calorieGoal,
      foodLogged:
        caloriesConsumed > 0 || proteinG > 0 || carbsG > 0 || fatG > 0,
      workoutsCompleted: Number(found?.workouts_completed) || 0,
      waterLiters:
        key === today
          ? Math.max(Number(found?.water_liters) || 0, todayDto.waterLiters)
          : Number(found?.water_liters) || 0,
      waterGoalLiters: Number(found?.water_goal_liters) || todayDto.waterGoalLiters,
      proteinG,
      carbsG,
      fatG,
    };
  };
  const calorieHistory = calendarWeekDates.map(dayFor);
  const monthHistory = monthDates.map(dayFor);

  const weeklyScore = await computeWeeklyScore(
    userId,
    weekStart,
    today,
    nutritionProfile?.trainingDaysPerWeek ?? null,
  );
  const weekWorkoutsCompleted = sumWeekWorkouts(calorieHistory);

  return {
    today: todayDto,
    weeklySteps,
    calorieHistory,
    monthHistory,
    weightTrendKg,
    primaryGoal: PRIMARY_GOALS.includes(nutritionProfile?.primaryGoal as PrimaryGoal)
      ? (nutritionProfile!.primaryGoal as PrimaryGoal)
      : null,
    weeklyScore,
    weekWorkoutsCompleted,
  };
}

export async function patchAnalyticsDaily(
  userId: string,
  patch: Partial<Record<string, number | null>>,
  entryDate?: string,
): Promise<void> {
  const date = entryDate ?? localTodayDate(await resolveUserTimezone(userId));

  const jsonPatch: Json = {};
  if (patch.weightKg !== undefined) jsonPatch.weight_kg = patch.weightKg;
  if (patch.caloriesConsumed !== undefined)
    jsonPatch.calories_consumed = patch.caloriesConsumed;
  if (patch.caloriesBurned !== undefined)
    jsonPatch.calories_burned = patch.caloriesBurned;
  if (patch.workoutsCompleted !== undefined)
    jsonPatch.workouts_completed = patch.workoutsCompleted;
  if (patch.workoutsTarget !== undefined)
    jsonPatch.workouts_target = patch.workoutsTarget;
  if (patch.waterLiters !== undefined) jsonPatch.water_liters = patch.waterLiters;
  if (patch.steps !== undefined) jsonPatch.steps = patch.steps;
  if (patch.proteinG !== undefined) jsonPatch.protein_g = patch.proteinG;
  if (patch.carbsG !== undefined) jsonPatch.carbs_g = patch.carbsG;
  if (patch.fatG !== undefined) jsonPatch.fat_g = patch.fatG;
  if (patch.proteinGoalG !== undefined)
    jsonPatch.protein_goal_g = patch.proteinGoalG;
  if (patch.carbsGoalG !== undefined) jsonPatch.carbs_goal_g = patch.carbsGoalG;
  if (patch.fatGoalG !== undefined) jsonPatch.fat_goal_g = patch.fatGoalG;
  if (patch.calorieGoal !== undefined) jsonPatch.calorie_goal = patch.calorieGoal;
  if (patch.waterGoalLiters !== undefined)
    jsonPatch.water_goal_liters = patch.waterGoalLiters;

  await writeAnalyticsDailyPatch(userId, date, jsonPatch);

  if (typeof patch.weightKg === "number" && Number.isFinite(patch.weightKg)) {
    const today = entryDate ? localTodayDate(await resolveUserTimezone(userId)) : date;
    if (date === today) await syncProfileWeight(userId, patch.weightKg);
  }
}

/** Profile weight follows logged weight once it moves this far (kg). */
export const PROFILE_WEIGHT_SYNC_KG = 1;

/**
 * Today's logged weight becomes the profile weight once it has moved at least
 * PROFILE_WEIGHT_SYNC_KG, so coaches and the calorie maths stop using the
 * sign-up weight forever. The automatic calorie and macro targets follow
 * (retargetAfterProfileChange keeps targets the user typed). Best effort.
 */
async function syncProfileWeight(userId: string, weightKg: number): Promise<void> {
  if (weightKg < 20 || weightKg > 500) return;
  try {
    const before = await readProfileForRetarget(userId);
    const current = before?.weightKg == null ? null : Number(before.weightKg);
    if (current !== null && Math.abs(current - weightKg) < PROFILE_WEIGHT_SYNC_KG) return;
    const saved = await writeProfileWeight(userId, Math.round(weightKg * 10) / 10);
    if (!saved) return;
    await retargetAfterProfileChange(userId, before);
  } catch (error) {
    logger.warn("[analytics.service] profile weight sync skipped", {
      error: error instanceof Error ? error.message : "unknown",
    });
  }
}

/** User-authored daily targets (calorie / workouts / water). */
export type GoalRetarget = {
  calorieGoal: number;
  proteinGoalG: number;
  carbsGoalG: number;
  fatGoalG: number;
};

/**
 * When the primary goal changes, the calorie and macro targets must follow it
 * (a build_muscle surplus must not stay on after a switch to recomposition).
 * If the user left the calorie field as it was, both are recomputed from the
 * profile for the new goal; if they typed their own calories, only the macros
 * follow. Null when the goal is unchanged or the profile is incomplete.
 */
export async function retargetForGoalChange(
  userId: string,
  nextGoal: PrimaryGoal,
  submittedCalorieGoal: number | undefined,
): Promise<GoalRetarget | null> {
  const profile = await readNutritionRecommendationProfile(createAnalyticsAdminReadClient(), userId);
  if (!profile || profile.primaryGoal === nextGoal) return null;
  const timezone = await resolveUserTimezone(userId);
  const asOf = new Date(`${localTodayDate(timezone)}T12:00:00.000Z`);
  const current = await getTodayNutritionSnapshot(userId);
  return goalRetarget(profile, nextGoal, Number(current.calorieGoal), submittedCalorieGoal, asOf);
}

/** Pure part of retargetForGoalChange. */
export function goalRetarget(
  profile: NonNullable<Awaited<ReturnType<typeof readNutritionRecommendationProfile>>>,
  nextGoal: PrimaryGoal,
  currentCalorieGoal: number,
  submittedCalorieGoal: number | undefined,
  asOf: Date,
): GoalRetarget | null {
  if (profile.primaryGoal === nextGoal) return null;
  if (
    !profile.birthDate ||
    profile.heightCm == null ||
    profile.weightKg == null ||
    !GENDERS.includes(profile.gender as Gender) ||
    !ACTIVITY_LEVELS.includes(profile.activityLevel as ActivityLevel)
  ) {
    return null;
  }
  if (submittedCalorieGoal !== undefined && submittedCalorieGoal !== currentCalorieGoal) {
    const minor = ageOnDate(profile.birthDate, asOf) < ADULT_AGE;
    return {
      calorieGoal: submittedCalorieGoal,
      ...macroGoalsFor(submittedCalorieGoal, Number(profile.weightKg), nextGoal, { minor }),
    };
  }
  const rec = recommendOnboardingNutrition(
    {
      gender: profile.gender as Gender,
      birthDate: profile.birthDate,
      heightCm: Number(profile.heightCm),
      weightKg: Number(profile.weightKg),
      activityLevel: profile.activityLevel as ActivityLevel,
      trainingDaysPerWeek: Number(profile.trainingDaysPerWeek) || 0,
      primaryGoal: nextGoal,
      experienceLevel: profile.experienceLevel ?? null,
    },
    asOf,
  );
  return {
    calorieGoal: rec.calorieTarget,
    proteinGoalG: rec.proteinGoalG,
    carbsGoalG: rec.carbsGoalG,
    fatGoalG: rec.fatGoalG,
  };
}

type NutritionProfile = NonNullable<Awaited<ReturnType<typeof readNutritionRecommendationProfile>>>;

/** The automatic targets for a profile, or null when an answer is missing. */
function automaticTargets(profile: NutritionProfile, asOf: Date) {
  const goal = profile.primaryGoal as PrimaryGoal | null;
  if (
    !goal ||
    !PRIMARY_GOALS.includes(goal) ||
    !profile.birthDate ||
    profile.heightCm == null ||
    profile.weightKg == null ||
    !GENDERS.includes(profile.gender as Gender) ||
    !ACTIVITY_LEVELS.includes(profile.activityLevel as ActivityLevel)
  ) {
    return null;
  }
  return recommendOnboardingNutrition(
    {
      gender: profile.gender as Gender,
      birthDate: profile.birthDate,
      heightCm: Number(profile.heightCm),
      weightKg: Number(profile.weightKg),
      activityLevel: profile.activityLevel as ActivityLevel,
      trainingDaysPerWeek: Number(profile.trainingDaysPerWeek) || 0,
      primaryGoal: goal,
      experienceLevel: profile.experienceLevel ?? null,
    },
    asOf,
  );
}

/**
 * When body or training answers change (weight, height, activity, training
 * days, training age), the calorie and macro targets follow, but only while
 * the user is still on the automatic targets: a calorie goal they typed
 * themselves (it no longer matches what the old answers produce) is kept.
 * Pure part, exported for tests.
 */
export function profileRetarget(
  before: NutritionProfile,
  after: NutritionProfile,
  currentCalorieGoal: number,
  asOf: Date,
): GoalRetarget | null {
  const previous = automaticTargets(before, asOf);
  const next = automaticTargets(after, asOf);
  if (!previous || !next) return null;
  // Typed by the user, or set by an older formula: leave it alone.
  if (Math.abs(previous.calorieTarget - currentCalorieGoal) > 10) return null;
  if (
    next.calorieTarget === previous.calorieTarget &&
    next.proteinGoalG === previous.proteinGoalG &&
    next.carbsGoalG === previous.carbsGoalG &&
    next.fatGoalG === previous.fatGoalG
  ) {
    return null;
  }
  return {
    calorieGoal: next.calorieTarget,
    proteinGoalG: next.proteinGoalG,
    carbsGoalG: next.carbsGoalG,
    fatGoalG: next.fatGoalG,
  };
}

/** Reads the answers before a profile change, for retargetAfterProfileChange. */
export async function readProfileForRetarget(userId: string): Promise<NutritionProfile | null> {
  try {
    return await readNutritionRecommendationProfile(createAnalyticsAdminReadClient(), userId);
  } catch {
    return null;
  }
}

/** Applies profileRetarget to today's targets. Best effort, never throws. */
export async function retargetAfterProfileChange(
  userId: string,
  before: NutritionProfile | null,
): Promise<GoalRetarget | null> {
  if (!before) return null;
  try {
    const after = await readNutritionRecommendationProfile(createAnalyticsAdminReadClient(), userId);
    if (!after) return null;
    const timezone = await resolveUserTimezone(userId);
    const asOf = new Date(`${localTodayDate(timezone)}T12:00:00.000Z`);
    const current = await getTodayNutritionSnapshot(userId);
    const result = profileRetarget(before, after, Number(current.calorieGoal), asOf);
    if (!result) return null;
    await patchAnalyticsDaily(userId, {
      calorieGoal: result.calorieGoal,
      proteinGoalG: result.proteinGoalG,
      carbsGoalG: result.carbsGoalG,
      fatGoalG: result.fatGoalG,
    });
    return result;
  } catch (error) {
    logger.warn("[analytics.service] profile retarget skipped", {
      error: error instanceof Error ? error.message : "unknown",
    });
    return null;
  }
}

export async function saveUserGoals(
  userId: string,
  goals: {
    calorieGoal?: number;
    workoutsTarget?: number;
    waterGoalLiters?: number;
    proteinGoalG?: number;
    carbsGoalG?: number;
    fatGoalG?: number;
  },
): Promise<AnalyticsDailyDTO> {
  await patchAnalyticsDaily(userId, {
    ...(goals.proteinGoalG !== undefined ? { proteinGoalG: goals.proteinGoalG } : {}),
    ...(goals.carbsGoalG !== undefined ? { carbsGoalG: goals.carbsGoalG } : {}),
    ...(goals.fatGoalG !== undefined ? { fatGoalG: goals.fatGoalG } : {}),
    ...(goals.calorieGoal !== undefined
      ? { calorieGoal: goals.calorieGoal }
      : {}),
    ...(goals.workoutsTarget !== undefined
      ? { workoutsTarget: goals.workoutsTarget }
      : {}),
    ...(goals.waterGoalLiters !== undefined
      ? { waterGoalLiters: goals.waterGoalLiters }
      : {}),
  });
  await invalidateAnalyticsCache(userId);
  return getTodayNutritionSnapshot(userId);
}

/**
 * Adds a logged meal's macros onto today's running totals (accumulate, not
 * overwrite). Uses an atomic SQL increment — no read-modify-write race.
 */
export async function addMealToAnalytics(
  userId: string,
  meal: { calories?: number; protein?: number; carbs?: number; fat?: number },
): Promise<void> {
  const add = {
    calories: Math.max(0, Math.round(meal.calories ?? 0)),
    protein: Math.max(0, Math.round(meal.protein ?? 0)),
    carbs: Math.max(0, Math.round(meal.carbs ?? 0)),
    fat: Math.max(0, Math.round(meal.fat ?? 0)),
  };
  if (add.calories + add.protein + add.carbs + add.fat === 0) return;

  const timezone = await resolveUserTimezone(userId);
  const date = localTodayDate(timezone);

  await writeAnalyticsMealIncrement(userId, date, add);
  await invalidateAnalyticsCache(userId);
}

/**
 * Atomically logs one completed workout for the user's local today.
 * Falls back to a snapshot + patch if the increment RPC is not deployed yet.
 */
/** Today's workouts, read fresh (no cache): decides whether one more counts. */
export async function readTodayWorkoutCount(userId: string): Promise<number> {
  const timezone = await resolveUserTimezone(userId);
  const row = await readAnalyticsDailyRow(
    createAnalyticsAdminReadClient(),
    userId,
    localTodayDate(timezone),
  );
  return Number(row?.workouts_completed) || 0;
}

/**
 * The "I did this" button and a finished plan session mark today as a workout
 * day. Pressing it for a second exercise, or after Alex's card already saved
 * today's workout, adds none: one workout a day (product decision, Dec 18).
 */
export async function markTodayWorkoutDone(userId: string): Promise<number> {
  const current = await readTodayWorkoutCount(userId);
  if (current >= 1) return current;
  return incrementTodayWorkout(userId);
}

export async function incrementTodayWorkout(userId: string): Promise<number> {
  const timezone = await resolveUserTimezone(userId);
  const date = localTodayDate(timezone);

  try {
    await writeAnalyticsWorkoutIncrement(userId, date);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (!/does not exist|42883|PGRST202|schema cache|not find the function/i.test(message)) {
      throw error;
    }
    const snapshot = await getTodayNutritionSnapshot(userId);
    await patchAnalyticsDaily(
      userId,
      { workoutsCompleted: (snapshot.workoutsCompleted ?? 0) + 1 },
      date,
    );
  }

  await invalidateAnalyticsCache(userId);
  const next = await getTodayNutritionSnapshot(userId);
  emitFirstActivation("activation.first_workout_completed", userId, "workout");
  return next.workoutsCompleted;
}

export async function syncHealthSteps(
  userId: string,
  entries: { date: string; steps: number; source: StepSource; timeZone?: string | null }[],
): Promise<void> {
  if (entries.length === 0) return;

  await writeHealthStepsBatch(userId, entries);

  // The day's value is the highest across sources, never a sum (3a).
  const dates = entries.map((entry) => entry.date).sort();
  // Service-role read scoped to this user: the background upload has no session.
  const stored = await readHealthStepsRange(
    createAnalyticsAdminReadClient(),
    userId,
    dates[0]!,
    dates[dates.length - 1]!,
  );
  const maxByDate = maxStepsByDate(stored);
  for (const entry of entries) {
    const prev = maxByDate.get(entry.date);
    if (prev === undefined || entry.steps > prev) maxByDate.set(entry.date, entry.steps);
  }
  const touched = new Set(entries.map((entry) => entry.date));

  await Promise.all(
    [...maxByDate.entries()]
      .filter(([date]) => touched.has(date))
      .map(([date, steps]) => patchAnalyticsDaily(userId, { steps }, date)),
  );
  await invalidateAnalyticsCache(userId);
}
