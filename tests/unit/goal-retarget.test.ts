import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { goalRetarget } from "@/lib/services/analytics.service";
import { recommendOnboardingNutrition } from "@/lib/nutrition/onboarding-recommendation";

const asOf = new Date("2026-12-20T12:00:00Z");
const profile = {
  gender: "male",
  birthDate: "1996-08-24",
  heightCm: 180,
  weightKg: 80,
  activityLevel: "sedentary",
  trainingDaysPerWeek: 4,
  primaryGoal: "build_muscle",
};

describe("goal change retargets calories and macros", () => {
  it("switching to recomposition replaces the surplus with the recomposition target", () => {
    const before = recommendOnboardingNutrition({ ...profile, primaryGoal: "build_muscle" } as never, asOf);
    const after = recommendOnboardingNutrition({ ...profile, primaryGoal: "recomposition" } as never, asOf);
    const out = goalRetarget(profile, "recomposition", before.calorieTarget, before.calorieTarget, asOf);
    expect(out).toEqual({
      calorieGoal: after.calorieTarget,
      proteinGoalG: after.proteinGoalG,
      carbsGoalG: after.carbsGoalG,
      fatGoalG: after.fatGoalG,
    });
    expect(after.calorieTarget).toBeLessThan(before.calorieTarget);
  });

  it("keeps calories the user typed and moves only the macros", () => {
    const out = goalRetarget(profile, "recomposition", 2900, 2400, asOf);
    expect(out?.calorieGoal).toBe(2400);
    expect(out?.proteinGoalG).toBe(160);
  });

  it("does nothing when the goal did not change or the profile is incomplete", () => {
    expect(goalRetarget(profile, "build_muscle", 2900, 2900, asOf)).toBeNull();
    expect(goalRetarget({ ...profile, birthDate: null }, "recomposition", 2900, 2900, asOf)).toBeNull();
  });
});

import { weightTrendTone } from "@/lib/analytics/weight-trend-tone";

describe("weight change colour follows the goal", () => {
  it("drop is good for weight loss, gain is good for muscle, neutral for recomposition", () => {
    expect(weightTrendTone(-0.5, "lose_weight")).toBe("good");
    expect(weightTrendTone(0.5, "lose_weight")).toBe("warn");
    expect(weightTrendTone(0.5, "build_muscle")).toBe("good");
    expect(weightTrendTone(0.4, "recomposition")).toBe("muted");
    expect(weightTrendTone(-0.4, "recomposition")).toBe("muted");
    expect(weightTrendTone(0, "lose_weight")).toBe("muted");
    expect(weightTrendTone(-0.5, null)).toBe("good");
  });
});
