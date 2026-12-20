import type {
  ActivityLevel,
  ExperienceLevel,
  Gender,
} from "@/lib/validations/onboarding.schema";
import type { PrimaryGoal } from "@/lib/validations/goals.schema";

export type OnboardingNutritionInput = {
  gender: Gender;
  birthDate: string;
  heightCm: number;
  weightKg: number;
  activityLevel: ActivityLevel;
  trainingDaysPerWeek: number;
  primaryGoal: PrimaryGoal;
  /**
   * Muscle gain: newer lifters can use a bigger surplus (they gain faster);
   * trained lifters gain slowly, so a big surplus becomes mostly fat.
   */
  experienceLevel?: ExperienceLevel | string | null;
};

export type OnboardingNutritionRecommendation = {
  maintenanceCalories: number;
  calorieTarget: number;
  workoutsTarget: number;
  /** K-031: daily macro goals derived from the target and body weight. */
  proteinGoalG: number;
  carbsGoalG: number;
  fatGoalG: number;
  /** Why a requested deficit was not applied, if it was not. */
  deficitBlocked: "minor" | "underweight" | null;
  /** About 35 ml per kg, a little more for people who train often. */
  waterGoalLiters: number;
};

export function waterGoalFor(weightKg: number, trainingDaysPerWeek: number): number {
  const base = weightKg * 0.035 + (trainingDaysPerWeek >= 4 ? 0.3 : 0);
  return Math.round(Math.min(4, Math.max(1.5, base)) * 10) / 10;
}

/**
 * Mifflin-St Jeor constants (kcal/day):
 * BMR = 10W(kg) + 6.25H(cm) - 5A(years) + sex term.
 *
 * The neutral term is the midpoint of the published male (+5) and female
 * (-161) terms. It avoids inferring sex physiology for "other" and
 * "prefer_not_to_say" while preserving the controlled male/female ordering.
 */
const MIFFLIN_SEX_TERM: Record<Gender, number> = {
  male: 5,
  female: -161,
  other: -78,
  prefer_not_to_say: -78,
};

/**
 * These are deliberately narrower than common all-in activity multipliers.
 * They model non-training lifestyle only; planned training is added separately
 * below so exercise is not counted twice.
 */
const LIFESTYLE_MULTIPLIER: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  lightly_active: 1.28,
  moderately_active: 1.36,
  very_active: 1.44,
  athlete: 1.52,
};

/**
 * Goal adjustments are conservative percentages applied after maintenance.
 * lose_weight is replaced by the fixed-range deficit below; its multiplier only
 * marks it as a deficit goal.
 */
/**
 * Planned training, averaged over the week: about 4.5 kcal per kg of body
 * weight per session (~360 kcal at 80 kg) on top of the lifestyle estimate.
 */
export const TRAINING_KCAL_PER_KG_SESSION = 4.5;

const GOAL_MULTIPLIER: Record<PrimaryGoal, number> = {
  lose_weight: 0.8,
  build_muscle: 1.1,
  recomposition: 0.95,
  stay_fit: 1,
  endurance: 1.05,
};

/** Surplus for build_muscle by training age (unknown level keeps 10 %). */
const BUILD_MUSCLE_MULTIPLIER: Record<ExperienceLevel, number> = {
  beginner: 1.1,
  intermediate: 1.07,
  advanced: 1.05,
};

export function goalMultiplier(goal: PrimaryGoal, experienceLevel?: string | null): number {
  if (goal === "build_muscle" && experienceLevel && experienceLevel in BUILD_MUSCLE_MULTIPLIER) {
    return BUILD_MUSCLE_MULTIPLIER[experienceLevel as ExperienceLevel];
  }
  return GOAL_MULTIPLIER[goal];
}

/**
 * Weight loss: about 20% of maintenance, rounded to 50 kcal and kept between
 * 350 and 600 kcal a day (product decision, Dec 18 2026). Floors below still apply.
 */
export const LOSE_WEIGHT_DEFICIT_SHARE = 0.2;
export const LOSE_WEIGHT_DEFICIT_MIN_KCAL = 350;
export const LOSE_WEIGHT_DEFICIT_MAX_KCAL = 600;

export function loseWeightDeficitKcal(maintenanceCalories: number): number {
  const raw = Math.round((maintenanceCalories * LOSE_WEIGHT_DEFICIT_SHARE) / 50) * 50;
  return Math.min(
    LOSE_WEIGHT_DEFICIT_MAX_KCAL,
    Math.max(LOSE_WEIGHT_DEFICIT_MIN_KCAL, raw),
  );
}

export const ONBOARDING_CALORIE_MIN = 800;
export const ONBOARDING_CALORIE_MAX = 6000;

/**
 * K-031: a deficit never goes below these without clinical supervision, nor
 * below the person's BMR. (800 kcal used to be the only floor.)
 */
const DEFICIT_FLOOR_KCAL: Record<Gender, number> = {
  male: 1500,
  female: 1200,
  other: 1350,
  prefer_not_to_say: 1350,
};
export const ADULT_AGE = 18;
export const UNDERWEIGHT_BMI = 18.5;

/** Protein g per kg body weight, by goal. */
const PROTEIN_G_PER_KG: Record<PrimaryGoal, number> = {
  // Fat loss first: in a deficit, high protein is what keeps the muscle.
  lose_weight: 2.0,
  build_muscle: 1.8,
  // Losing fat while building muscle needs the top of the 1.6-2.2 range.
  recomposition: 2.0,
  stay_fit: 1.4,
  endurance: 1.4,
};
/** Under 18: no deficit, and a moderate protein target for growth. */
const MINOR_PROTEIN_G_PER_KG = 1.5;
const FAT_SHARE = 0.27;
const MIN_FAT_G_PER_KG = 0.6;
const MIN_CARBS_G = 50;

export function macroGoalsFor(
  calorieTarget: number,
  weightKg: number,
  goal: PrimaryGoal,
  options: { minor?: boolean } = {},
): { proteinGoalG: number; carbsGoalG: number; fatGoalG: number } {
  const perKg = options.minor ? MINOR_PROTEIN_G_PER_KG : PROTEIN_G_PER_KG[goal];
  const protein = Math.min(
    220,
    Math.round(weightKg * perKg),
    Math.round((calorieTarget * 0.35) / 4),
  );
  const fat = Math.max(
    Math.round(weightKg * MIN_FAT_G_PER_KG),
    Math.round((calorieTarget * FAT_SHARE) / 9),
  );
  const carbs = Math.max(
    MIN_CARBS_G,
    Math.round((calorieTarget - protein * 4 - fat * 9) / 4),
  );
  return { proteinGoalG: protein, carbsGoalG: carbs, fatGoalG: fat };
}

export function ageOnDate(birthDate: string, asOfDate: Date): number {
  const [year, month, day] = birthDate.split("-").map(Number);
  let age = asOfDate.getUTCFullYear() - year;
  const beforeBirthday =
    asOfDate.getUTCMonth() + 1 < month ||
    (asOfDate.getUTCMonth() + 1 === month && asOfDate.getUTCDate() < day);
  if (beforeBirthday) age -= 1;
  return age;
}

/**
 * Pure recommendation calculation. Requiring `asOfDate` keeps age-dependent
 * output deterministic; callers normally provide today's date.
 */
export function recommendOnboardingNutrition(
  input: OnboardingNutritionInput,
  asOfDate: Date,
): OnboardingNutritionRecommendation {
  const age = ageOnDate(input.birthDate, asOfDate);
  const bmr =
    10 * input.weightKg +
    6.25 * input.heightCm -
    5 * age +
    MIFFLIN_SEX_TERM[input.gender];
  const maintenanceCalories = Math.min(
    ONBOARDING_CALORIE_MAX,
    Math.max(
      ONBOARDING_CALORIE_MIN,
      Math.round(
        bmr * LIFESTYLE_MULTIPLIER[input.activityLevel] +
          (Math.max(0, Math.min(7, input.trainingDaysPerWeek)) *
            TRAINING_KCAL_PER_KG_SESSION *
            input.weightKg) /
            7,
      ),
    ),
  );
  const multiplier = goalMultiplier(input.primaryGoal, input.experienceLevel);
  const heightM = input.heightCm / 100;
  const bmi = heightM > 0 ? input.weightKg / (heightM * heightM) : 0;
  // K-031: no calorie deficit for minors or underweight adults; they get
  // maintenance instead (e.g. a 16-year-old at BMI 16.4 was given ~1,200 kcal).
  const deficitBlocked: OnboardingNutritionRecommendation["deficitBlocked"] =
    multiplier < 1
      ? age < ADULT_AGE
        ? "minor"
        : bmi > 0 && bmi < UNDERWEIGHT_BMI
          ? "underweight"
          : null
      : null;
  let target = deficitBlocked
    ? maintenanceCalories
    : input.primaryGoal === "lose_weight"
      ? maintenanceCalories - loseWeightDeficitKcal(maintenanceCalories)
      : Math.round(maintenanceCalories * multiplier);
  if (target < maintenanceCalories) {
    const floor = Math.max(DEFICIT_FLOOR_KCAL[input.gender], Math.round(bmr));
    target = Math.max(target, Math.min(floor, maintenanceCalories));
  }
  const calorieTarget = Math.min(
    ONBOARDING_CALORIE_MAX,
    Math.max(ONBOARDING_CALORIE_MIN, target),
  );

  return {
    maintenanceCalories,
    calorieTarget,
    ...macroGoalsFor(calorieTarget, input.weightKg, input.primaryGoal, {
      minor: age < ADULT_AGE,
    }),
    deficitBlocked,
    waterGoalLiters: waterGoalFor(input.weightKg, input.trainingDaysPerWeek),
    // Existing goals API requires at least one; zero training days maps to a
    // sensible weekly movement/check-in target without changing that contract.
    workoutsTarget: Math.max(1, input.trainingDaysPerWeek),
  };
}
