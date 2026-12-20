import { describe, expect, it } from "vitest";
import {
  loseWeightDeficitKcal,
  recommendOnboardingNutrition,
  type OnboardingNutritionInput,
} from "@/lib/nutrition/onboarding-recommendation";
import { ACTIVITY_LEVELS } from "@/lib/validations/onboarding.schema";
import { PRIMARY_GOALS } from "@/lib/validations/goals.schema";

const TODAY = new Date("2026-08-24T12:00:00Z");
const BASE: OnboardingNutritionInput = {
  gender: "male",
  birthDate: "1996-08-24",
  heightCm: 180,
  weightKg: 80,
  activityLevel: "moderately_active",
  trainingDaysPerWeek: 3,
  primaryGoal: "stay_fit",
};

const calories = (patch: Partial<OnboardingNutritionInput> = {}) =>
  recommendOnboardingNutrition({ ...BASE, ...patch }, TODAY).calorieTarget;
const maintenance = (patch: Partial<OnboardingNutritionInput> = {}) =>
  recommendOnboardingNutrition({ ...BASE, ...patch }, TODAY).maintenanceCalories;

describe("onboarding nutrition recommendation", () => {
  it("uses ordered Mifflin sex terms and a shared neutral term", () => {
    const male = calories({ gender: "male" });
    const female = calories({ gender: "female" });
    const other = calories({ gender: "other" });
    const privateGender = calories({ gender: "prefer_not_to_say" });

    expect(female).toBeLessThan(other);
    expect(other).toBeLessThan(male);
    expect(privateGender).toBe(other);
  });

  it("increases monotonically across lifestyle levels", () => {
    const targets = ACTIVITY_LEVELS.map((activityLevel) =>
      calories({ activityLevel }),
    );
    expect(targets).toEqual([...targets].sort((a, b) => a - b));
    expect(new Set(targets).size).toBe(targets.length);
  });

  it("adds planned training to maintenance, about 4.5 kcal per kg per session", () => {
    const recommendations = Array.from({ length: 8 }, (_, trainingDaysPerWeek) =>
      recommendOnboardingNutrition({ ...BASE, trainingDaysPerWeek }, TODAY),
    );
    for (let d = 1; d < 8; d += 1) {
      expect(recommendations[d].maintenanceCalories).toBeGreaterThan(recommendations[d - 1].maintenanceCalories);
    }
    const perDay = recommendations[7].maintenanceCalories - recommendations[0].maintenanceCalories;
    expect(perDay).toBeCloseTo(4.5 * BASE.weightKg, -1);
    expect(recommendations[7].workoutsTarget).toBe(7);
  });

  it("keeps recomposition a small deficit from a maintenance that counts training", () => {
    const desk4 = recommendOnboardingNutrition(
      { ...BASE, activityLevel: "sedentary", trainingDaysPerWeek: 4, primaryGoal: "recomposition" },
      TODAY,
    );
    expect(desk4.calorieTarget).toBe(Math.round(desk4.maintenanceCalories * 0.95));
    expect(desk4.proteinGoalG).toBe(Math.min(220, Math.round(BASE.weightKg * 2)));
  });

  it("derives the goal-adjusted target from returned maintenance", () => {
    expect(calories({ primaryGoal: "lose_weight" })).toBe(
      maintenance() - loseWeightDeficitKcal(maintenance()),
    );
    expect(calories({ primaryGoal: "stay_fit" })).toBe(maintenance());
    expect(calories({ primaryGoal: "build_muscle" })).toBe(
      Math.round(maintenance() * 1.1),
    );
  });

  it("applies all goal adjustments in the documented order", () => {
    const byGoal = Object.fromEntries(
      PRIMARY_GOALS.map((primaryGoal) => [
        primaryGoal,
        calories({ primaryGoal }),
      ]),
    );
    expect(byGoal.lose_weight).toBeLessThan(byGoal.recomposition);
    expect(byGoal.recomposition).toBeLessThan(byGoal.stay_fit);
    expect(byGoal.stay_fit).toBeLessThan(byGoal.endurance);
    expect(byGoal.endurance).toBeLessThan(byGoal.build_muscle);
  });

  it("clamps calories and maps zero training days to the API minimum", () => {
    expect(
      calories({
        birthDate: "1920-01-01",
        heightCm: 50,
        weightKg: 20,
        activityLevel: "sedentary",
        trainingDaysPerWeek: 0,
        primaryGoal: "lose_weight",
      }),
    ).toBe(800);
    expect(
      calories({
        birthDate: "2000-01-01",
        heightCm: 280,
        weightKg: 500,
        activityLevel: "athlete",
        trainingDaysPerWeek: 7,
        primaryGoal: "build_muscle",
      }),
    ).toBe(6000);
    expect(
      recommendOnboardingNutrition(
        { ...BASE, trainingDaysPerWeek: 0 },
        TODAY,
      ).workoutsTarget,
    ).toBe(1);
  });
});

describe("K-031: calorie plan safety and personal macros", () => {
  const rec = (patch: Partial<OnboardingNutritionInput>) =>
    recommendOnboardingNutrition({ ...BASE, ...patch }, TODAY);

  it("an underweight 16-year-old asking to lose weight gets maintenance, not a deficit", () => {
    const r = rec({ gender: "female", birthDate: "2010-03-01", heightCm: 165, weightKg: 44.6, activityLevel: "sedentary", primaryGoal: "lose_weight" });
    expect(r.deficitBlocked).toBe("minor");
    expect(r.calorieTarget).toBe(r.maintenanceCalories);
  });

  it("an underweight adult gets no deficit either", () => {
    const r = rec({ gender: "female", heightCm: 170, weightKg: 50, primaryGoal: "lose_weight" });
    expect(r.deficitBlocked).toBe("underweight");
    expect(r.calorieTarget).toBe(r.maintenanceCalories);
  });

  it("a deficit never drops below the sex floor or BMR", () => {
    const r = rec({ gender: "female", birthDate: "1960-01-01", heightCm: 150, weightKg: 58, activityLevel: "sedentary", primaryGoal: "lose_weight" });
    expect(r.deficitBlocked).toBeNull();
    expect(r.calorieTarget).toBeGreaterThanOrEqual(Math.min(1200, r.maintenanceCalories));
  });

  it("an ordinary adult still gets the conservative deficit", () => {
    const r = rec({ primaryGoal: "lose_weight" });
    expect(r.deficitBlocked).toBeNull();
    expect(r.calorieTarget).toBeLessThan(r.maintenanceCalories);
  });

  it("macros differ by body and goal instead of 150/250/65 for everyone", () => {
    const small = rec({ gender: "female", heightCm: 160, weightKg: 55 });
    const large = rec({ weightKg: 100, primaryGoal: "build_muscle" });
    expect(small.proteinGoalG).toBeLessThan(large.proteinGoalG);
    expect([small.proteinGoalG, small.carbsGoalG, small.fatGoalG]).not.toEqual([150, 250, 65]);
    for (const r of [small, large]) {
      const kcal = r.proteinGoalG * 4 + r.carbsGoalG * 4 + r.fatGoalG * 9;
      expect(Math.abs(kcal - r.calorieTarget)).toBeLessThan(r.calorieTarget * 0.08);
    }
  });

  it("weight loss deficit is about 20% of maintenance, kept between 350 and 600 kcal", () => {
    expect(loseWeightDeficitKcal(1500)).toBe(350);
    expect(loseWeightDeficitKcal(2250)).toBe(450);
    expect(loseWeightDeficitKcal(4000)).toBe(600);
    for (const patch of [
      { gender: "female" as const, heightCm: 160, weightKg: 70, activityLevel: "sedentary" as const },
      { weightKg: 110, activityLevel: "very_active" as const },
      {},
    ]) {
      const r = rec({ ...patch, primaryGoal: "lose_weight" });
      const gap = r.maintenanceCalories - r.calorieTarget;
      expect(gap).toBeGreaterThan(0);
      expect(gap).toBeLessThanOrEqual(600);
    }
  });

  it("under 18 gets protein at about 1.5 g/kg", () => {
    const r = rec({ birthDate: "2010-03-01", weightKg: 60, primaryGoal: "build_muscle" });
    expect(r.proteinGoalG).toBe(90);
  });
});
