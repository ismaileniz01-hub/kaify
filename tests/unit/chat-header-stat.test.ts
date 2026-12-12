import { describe, expect, it } from "vitest";
import { coachHeaderStat } from "@/lib/chat/header-stat";
import type { HomeDTO } from "@/lib/services/home.service";

const home = {
  stats: { steps: null, streak: 6, goalPercent: 64 },
  goals: { configured: true, primaryGoal: null, calorieGoal: 1950, workoutsTarget: 4, waterGoalLiters: 2.5 },
  weeklyReview: { workouts: 3 },
} as unknown as HomeDTO;
const base = { home, weightKg: 78.4, imperial: false };

describe("coach header stat", () => {
  it("gives each coach their own figure", () => {
    expect(coachHeaderStat("maya", base)).toEqual({ kind: "calories", percent: 64 });
    expect(coachHeaderStat("alex", base)).toEqual({ kind: "workouts", done: 3, target: 4 });
    expect(coachHeaderStat("leo", base)).toEqual({ kind: "weight", value: 78.4, unit: "kg" });
    expect(coachHeaderStat("kai", base)).toEqual({ kind: "streak", days: 6 });
  });

  it("converts weight for imperial readers", () => {
    expect(coachHeaderStat("leo", { ...base, imperial: true })).toEqual({ kind: "weight", value: 172.9, unit: "lb" });
  });

  it("shows nothing when the figure is missing", () => {
    const none = { home: null, weightKg: null, imperial: false };
    expect(coachHeaderStat("maya", none)).toBeNull();
    expect(coachHeaderStat("alex", none)).toBeNull();
    expect(coachHeaderStat("leo", none)).toBeNull();
    expect(coachHeaderStat("kai", none)).toBeNull();
    const noTarget = { ...home, goals: { ...home.goals, workoutsTarget: 0 } } as HomeDTO;
    expect(coachHeaderStat("alex", { ...base, home: noTarget })).toBeNull();
    expect(coachHeaderStat("leo", { ...base, weightKg: 0 })).toBeNull();
  });
});
