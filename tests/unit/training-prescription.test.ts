import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  coachPlanLines,
  experienceFromHistory,
  trainingTier,
} from "@/lib/coaching/training-prescription";
import { formatTrustedProfileContext } from "@/lib/ai/chat-context";
import { splitSafetyAndGeneralState } from "@/lib/kaios/context/safety-state";
import { profileRetarget } from "@/lib/services/analytics.service";
import {
  goalMultiplier,
  recommendOnboardingNutrition,
  waterGoalFor,
} from "@/lib/nutrition/onboarding-recommendation";

describe("sign-up answers become concrete coaching rules", () => {
  it("derives the stored level from how long the user has trained", () => {
    expect(experienceFromHistory("none")).toBe("beginner");
    expect(experienceFromHistory("under_1y")).toBe("beginner");
    expect(experienceFromHistory("1_3y")).toBe("intermediate");
    expect(experienceFromHistory("3_5y")).toBe("intermediate");
    expect(experienceFromHistory("over_5y")).toBe("advanced");
    // Older profiles without the answer still get a tier from the label.
    expect(trainingTier(null, "advanced")).toBe("advanced");
    expect(trainingTier(null, null)).toBeNull();
  });

  it("gives a newcomer and a 5-year lifter different volume, effort and progression", () => {
    const newcomer = coachPlanLines({ trainingHistory: "none", primaryGoal: "build_muscle", trainingDaysPerWeek: 3 }).join("\n");
    const veteran = coachPlanLines({ trainingHistory: "over_5y", primaryGoal: "build_muscle", trainingDaysPerWeek: 6 }).join("\n");
    expect(newcomer).toContain("level new");
    expect(newcomer).toContain("8-12 hard sets");
    expect(newcomer).toContain("RIR 3-4");
    expect(newcomer).toContain("3x full body");
    expect(veteran).toContain("level advanced");
    expect(veteran).toContain("16-22 hard sets");
    expect(veteran).toContain("periodised");
    expect(veteran).toContain("push/pull/legs x2");
    // Lean-gain target shrinks with training age.
    expect(newcomer).toContain("+0.25 to +0.5 %");
    expect(veteran).toContain("+0.1 to +0.2 %");
  });

  it("puts fat loss first for lose_weight and keeps heavy lifting", () => {
    const lines = coachPlanLines({ trainingHistory: "1_3y", primaryGoal: "lose_weight", trainingDaysPerWeek: 4 }).join("\n");
    expect(lines).toContain("fat loss first");
    expect(lines).toContain("-0.5 to -1 % body weight per week");
    expect(lines).toContain("calorie deficit with high protein");
    expect(lines).toContain("upper/lower x2");
  });

  it("recomposition judges progress by waist and strength, not the scale", () => {
    const lines = coachPlanLines({ trainingHistory: "under_1y", primaryGoal: "recomposition" }).join("\n");
    expect(lines).toContain("recomposition, strength and muscle first");
    expect(lines).toContain("waist");
  });

  it("keeps minors away from max-effort work and uses home equipment progressions", () => {
    const lines = coachPlanLines({ trainingHistory: "1_3y", primaryGoal: "build_muscle", equipmentAccess: "home", under18: true }).join("\n");
    expect(lines).toContain("RIR 2+ always, no 1RM tests (under 18)");
    expect(lines).toContain("dumbbell, band and bodyweight");
  });

  it("invents nothing for a profile without answers", () => {
    expect(coachPlanLines({})).toEqual([]);
  });

  it("reaches USER_CONTEXT as sticky lines that survive the prompt budget", () => {
    const ctx = formatTrustedProfileContext({
      primaryGoal: "lose_weight",
      trainingHistory: "3_5y",
      experienceLevel: "intermediate",
      trainingDaysPerWeek: 4,
      countryCode: "tr",
      isNatural: true,
    });
    expect(ctx).toContain("training_age: 3_5y");
    expect(ctx).toContain("user_country: TR");
    expect(ctx).toContain("lifter_status: natural");
    const { stickyState, generalState } = splitSafetyAndGeneralState(ctx);
    for (const key of ["training_plan", "goal_plan", "nutrition_focus", "training_age", "lifter_status", "user_country"]) {
      expect(stickyState).toContain(key);
    }
    expect(generalState ?? "").not.toContain("training_plan");
    // Each plan line is one USER_CONTEXT entry (entries are split on ";").
    expect(ctx.split(";").find((p) => p.includes("training_plan"))).toContain("deload");
  });
});

describe("nutrition follows goal and training age", () => {
  const base = {
    gender: "male" as const,
    birthDate: "1995-01-01",
    heightCm: 180,
    weightKg: 80,
    activityLevel: "moderately_active" as const,
    trainingDaysPerWeek: 4,
  };
  const asOf = new Date("2026-12-20T12:00:00Z");

  it("uses a smaller surplus for trained lifters", () => {
    expect(goalMultiplier("build_muscle", "beginner")).toBe(1.1);
    expect(goalMultiplier("build_muscle", "advanced")).toBe(1.05);
    const novice = recommendOnboardingNutrition({ ...base, primaryGoal: "build_muscle", experienceLevel: "beginner" }, asOf);
    const veteran = recommendOnboardingNutrition({ ...base, primaryGoal: "build_muscle", experienceLevel: "advanced" }, asOf);
    expect(veteran.calorieTarget).toBeLessThan(novice.calorieTarget);
    expect(veteran.maintenanceCalories).toBe(novice.maintenanceCalories);
  });

  it("gives fat loss the high protein that keeps muscle", () => {
    const cut = recommendOnboardingNutrition({ ...base, primaryGoal: "lose_weight" }, asOf);
    expect(cut.proteinGoalG).toBe(160);
    expect(cut.calorieTarget).toBeLessThan(cut.maintenanceCalories);
  });

  it("sets water from body weight", () => {
    expect(waterGoalFor(80, 4)).toBe(3.1);
    expect(waterGoalFor(40, 0)).toBe(1.5);
    expect(waterGoalFor(140, 6)).toBe(4);
  });
});

describe("profile changes move automatic targets only", () => {
  const asOf = new Date("2026-12-20T12:00:00Z");
  const before = {
    gender: "female",
    birthDate: "1992-05-05",
    heightCm: 165,
    weightKg: 70,
    activityLevel: "lightly_active",
    trainingDaysPerWeek: 3,
    experienceLevel: "beginner",
    primaryGoal: "lose_weight",
  };
  const auto = recommendOnboardingNutrition(before as never, asOf).calorieTarget;

  it("follows a weight change while the user is on automatic targets", () => {
    const after = { ...before, weightKg: 66 };
    const out = profileRetarget(before, after, auto, asOf);
    const expected = recommendOnboardingNutrition(after as never, asOf);
    expect(out).toEqual({
      calorieGoal: expected.calorieTarget,
      proteinGoalG: expected.proteinGoalG,
      carbsGoalG: expected.carbsGoalG,
      fatGoalG: expected.fatGoalG,
    });
  });

  it("follows more training days", () => {
    const out = profileRetarget(before, { ...before, trainingDaysPerWeek: 5 }, auto, asOf);
    expect(out?.calorieGoal).toBeGreaterThan(auto);
  });

  it("keeps a calorie goal the user typed", () => {
    expect(profileRetarget(before, { ...before, weightKg: 66 }, auto + 300, asOf)).toBeNull();
  });

  it("does nothing when an answer is missing", () => {
    expect(profileRetarget({ ...before, birthDate: null }, { ...before, weightKg: 66 }, auto, asOf)).toBeNull();
  });
});
