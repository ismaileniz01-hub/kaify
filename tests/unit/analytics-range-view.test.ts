import { describe, expect, it } from "vitest";
import { buildRangeView, rangeDays } from "@/lib/analytics/range-view";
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

  it("has no average without a logged day and uses the fallback goal", () => {
    const view = buildRangeView([], 1900);
    expect(view.average).toBeNull();
    expect(view.goal).toBe(1900);
  });
});
