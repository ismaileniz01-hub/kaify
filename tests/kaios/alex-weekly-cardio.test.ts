import { describe, expect, it } from "vitest";
import {
  ensureAlexWeeklyCardio,
  goalNeedsWeeklyCardio,
  weeklyCardioExercise,
  withWeeklyCardio,
} from "@/lib/kaios/alex/weekly-cardio";
import type { PlanDay } from "@/lib/kaios/plan-speech";

const FOUR_DAY: PlanDay[] = [
  {
    dayKey: "Pazartesi",
    focus: "Push",
    exercises: [
      { name: "Bench press", sets: 4, reps: "8" },
      { name: "Overhead press", sets: 3, reps: "10" },
    ],
  },
  {
    dayKey: "Salı",
    focus: "Bacak",
    exercises: [{ name: "Squat", sets: 4, reps: "6" }],
  },
  {
    dayKey: "Perşembe",
    focus: "Pull",
    exercises: [{ name: "Lat pulldown", sets: 4, reps: "10" }],
  },
  {
    dayKey: "Cuma",
    focus: "Upper",
    exercises: [{ name: "Dumbbell row", sets: 3, reps: "12" }],
  },
];

const cardioDays = (days: PlanDay[]) =>
  days.filter((day) =>
    (day.exercises ?? []).some((exercise) => /kardiyo|cardio/i.test(exercise.name ?? "")),
  );

describe("alex weekly cardio", () => {
  it("treats fat loss and recomposition as cardio goals", () => {
    expect(goalNeedsWeeklyCardio("lose_weight")).toBe(true);
    expect(goalNeedsWeeklyCardio("recomposition")).toBe(true);
    expect(goalNeedsWeeklyCardio("build_muscle")).toBe(false);
  });

  it("adds exactly 2 cardio sessions, not one per day", () => {
    const { days, patched } = withWeeklyCardio(FOUR_DAY, "tr");
    expect(patched).toBe(true);
    expect(cardioDays(days)).toHaveLength(2);
  });

  it("keeps cardio off leg days and off the day before a leg day", () => {
    const { days } = withWeeklyCardio(FOUR_DAY, "tr");
    const picked = cardioDays(days).map((day) => day.dayKey);
    expect(picked).not.toContain("Salı");
    expect(picked).not.toContain("Pazartesi");
    expect(picked).toEqual(["Perşembe", "Cuma"]);
  });

  it("leaves a week that already has 2 cardio sessions alone", () => {
    const days = [
      { dayKey: "Mon", exercises: [{ name: "Bench", sets: 3, reps: "8" }, { name: "HIIT bike", sets: 1, reps: "15 min" }] },
      { dayKey: "Wed", exercises: [{ name: "Row", sets: 3, reps: "10" }, { name: "Incline walk", sets: 1, reps: "35 min" }] },
      { dayKey: "Fri", exercises: [{ name: "Squat", sets: 3, reps: "5" }] },
    ];
    const out = withWeeklyCardio(days, "en");
    expect(out.patched).toBe(false);
    expect(out.days).toBe(days);
  });

  it("adds one more when the week has a single cardio session", () => {
    const days = [
      { dayKey: "Mon", exercises: [{ name: "Bench", sets: 3, reps: "8" }, { name: "Incline walk", sets: 1, reps: "30 min" }] },
      { dayKey: "Wed", exercises: [{ name: "Row", sets: 3, reps: "10" }] },
    ];
    const out = withWeeklyCardio(days, "en");
    expect(out.patched).toBe(true);
    expect(out.days[1]?.exercises?.at(-1)?.name).toMatch(/Cardio/);
    expect(out.days[0]?.exercises).toHaveLength(2);
  });

  it("injects cardio and the step line into an Alex fat-loss program", () => {
    const out = ensureAlexWeeklyCardio({
      coachId: "alex",
      intent: "programming",
      locale: "tr",
      userState: "primary_goal: lose_weight; experience_level: intermediate",
      envelope: {
        message: "Pazartesi Push programın hazır.",
        ui: { cardType: "workout_plan", days: FOUR_DAY },
      },
    });
    const days = (out.ui as { days: typeof FOUR_DAY }).days;
    expect(cardioDays(days)).toHaveLength(2);
    expect(out.message).toMatch(/Haftada 2 kardiyo/);
    expect(out.message).toMatch(/adım/);
    expect(out.message).not.toMatch(/Zone 2/);
  });

  it("leaves muscle-gain programs unchanged", () => {
    const envelope = {
      message: "Pazartesi Push programın hazır.",
      ui: { cardType: "workout_plan", days: FOUR_DAY },
    };
    const out = ensureAlexWeeklyCardio({
      coachId: "alex",
      intent: "programming",
      locale: "en",
      userState: "primary_goal: build_muscle",
      envelope,
    });
    expect(out).toBe(envelope);
  });

  it("offers HIIT or steady cardio, the user's pick", () => {
    expect(weeklyCardioExercise("en").notes).toMatch(/HIIT.*your pick/);
  });
});
