import { describe, expect, it } from "vitest";
import {
  buildRangeView,
  intakeChangeIsGood,
  percentChange,
  previousDays,
  rangeDays,
} from "@/lib/analytics/range-view";
import type { CalorieDayDTO } from "@/lib/services/analytics.service";

function day(date: string, consumed: number, extra: Partial<CalorieDayDTO> = {}): CalorieDayDTO {
  return {
    date,
    caloriesConsumed: consumed,
    caloriesBurned: 0,
    calorieGoal: 2000,
    maintenanceCalories: 2300,
    foodLogged: consumed > 0,
    workoutsCompleted: 0,
    waterLiters: 0,
    waterGoalLiters: 2.5,
    proteinG: 0,
    carbsG: 0,
    fatG: 0,
    ...extra,
  };
}

const WEEK = [day("2026-12-07", 1800), day("2026-12-08", 0), day("2026-12-09", 2200), day("2026-12-10", 1500)];
const MONTH = [day("2026-11-11", 1900), ...WEEK];

describe("rangeDays", () => {
  it("keeps only today for the day view", () => {
    expect(rangeDays("day", WEEK, MONTH, "2026-12-09").map((d) => d.date)).toEqual(["2026-12-09"]);
  });

  it("drops future days from the week", () => {
    expect(rangeDays("week", WEEK, MONTH, "2026-12-09").map((d) => d.date)).toEqual([
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
    ]);
  });

  it("uses the month history, and falls back to the week when it is missing", () => {
    expect(rangeDays("month", WEEK, MONTH, "2026-12-10")).toHaveLength(5);
    expect(rangeDays("month", WEEK, undefined, "2026-12-10")).toHaveLength(4);
  });
});

describe("buildRangeView", () => {
  it("averages logged days only and sums burn and workouts", () => {
    const view = buildRangeView(
      [day("a", 1800, { caloriesBurned: 300, workoutsCompleted: 1 }), day("b", 0), day("c", 2200, { caloriesBurned: 200 })],
      1900,
    );
    expect(view.average).toBe(2000);
    expect(view.burned).toBe(500);
    expect(view.workouts).toBe(1);
    expect(view.loggedDays).toBe(2);
    expect(view.days).toBe(3);
    expect(view.goal).toBe(2000);
  });

  it("totals the range and budgets the days still to come in it", () => {
    const view = buildRangeView(
      [
        day("a", 1800, { waterLiters: 2, proteinG: 100, carbsG: 200, fatG: 60 }),
        day("b", 2100, { calorieGoal: 1950, waterLiters: 1.5, proteinG: 90 }),
      ],
      1900,
      7,
    );
    expect(view.consumed).toBe(3900);
    expect(view.elapsedBudget).toBe(3950);
    // Two days that happened plus five more at the latest target.
    expect(view.budget).toBe(3950 + 5 * 1950);
    expect(view.water).toBe(3.5);
    expect(view.waterGoal).toBe(7 * 2.5);
    expect([view.protein, view.carbs, view.fat]).toEqual([190, 200, 60]);
  });

  it("budgets only the days given when no span is passed", () => {
    const view = buildRangeView([day("a", 1800), day("b", 1700)], 1900);
    expect(view.budget).toBe(4000);
    expect(view.waterGoal).toBe(5);
  });

  it("has no average without a logged day and uses the fallback goal", () => {
    const view = buildRangeView([], 1900);
    expect(view.average).toBeNull();
    expect(view.goal).toBe(1900);
  });
});

describe("previousDays", () => {
  const dates = (days: CalorieDayDTO[]) => days.map((d) => d.date);
  const LONG = Array.from({ length: 60 }, (_, i) => {
    const date = new Date(Date.UTC(2026, 9, 13 + i)).toISOString().slice(0, 10);
    return day(date, 1800);
  });
  const today = LONG.at(-1)!.date; // 2026-12-11
  const week = LONG.slice(-3); // a week three days in

  it("compares the day with yesterday", () => {
    expect(dates(previousDays("day", week, LONG, today))).toEqual(["2026-12-10"]);
  });

  it("compares a week under way with the same days of last week", () => {
    expect(dates(previousDays("week", week, LONG, today))).toEqual(["2026-12-02", "2026-12-03", "2026-12-04"]);
  });

  it("compares the month with the 30 days before it", () => {
    const before = previousDays("month", week, LONG, today);
    expect(before).toHaveLength(30);
    expect(before[0].date).toBe("2026-10-13");
    expect(before.at(-1)?.date).toBe("2026-11-11");
  });

  it("is empty when the history is too short", () => {
    expect(previousDays("week", week, undefined, today)).toEqual([]);
    expect(previousDays("month", week, LONG.slice(-40), today)).toEqual([]);
  });
});

describe("percentChange", () => {
  it("rounds the change and needs a base", () => {
    expect(percentChange(1120, 1000)).toBe(12);
    expect(percentChange(900, 1000)).toBe(-10);
    expect(percentChange(900, 0)).toBeNull();
    expect(percentChange(null, 1000)).toBeNull();
  });
});

describe("intakeChangeIsGood", () => {
  it("is good when the average moves toward the target", () => {
    expect(intakeChangeIsGood(1800, 1500, 2000)).toBe(true);
    expect(intakeChangeIsGood(2400, 2100, 2000)).toBe(false);
    expect(intakeChangeIsGood(2050, 2300, 2000)).toBe(true);
  });

  it("prefers less without a target", () => {
    expect(intakeChangeIsGood(1800, 1900, 0)).toBe(true);
  });
});
