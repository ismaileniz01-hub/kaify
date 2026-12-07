import { describe, expect, it } from "vitest";
import { buildWeekSlots, chartCeiling, lastPastIndex, slotAt } from "@/lib/analytics/week-slots";

const day = (date: string, consumed: number, extra: Partial<{ foodLogged: boolean; workouts: number }> = {}) => ({
  date,
  caloriesConsumed: consumed,
  caloriesBurned: 200,
  calorieGoal: 1950,
  foodLogged: extra.foodLogged ?? consumed > 0,
  workoutsCompleted: extra.workouts ?? 0,
});

describe("buildWeekSlots", () => {
  it("pads a Monday-only week with six days still to come", () => {
    const slots = buildWeekSlots([day("2026-12-07", 900)]);
    expect(slots).toHaveLength(7);
    expect(slots[0]).toMatchObject({ date: "2026-12-07", past: true, consumed: 900, logged: true });
    expect(slots[6]).toMatchObject({ date: "2026-12-13", past: false, consumed: 0, goal: 1950 });
    expect(lastPastIndex(slots)).toBe(0);
  });

  it("keeps a full week as is and counts workouts", () => {
    const week = Array.from({ length: 7 }, (_, i) => day(`2026-11-${String(30 + i).padStart(2, "0")}`, 1800, { workouts: i % 2 }));
    week[1] = day("2026-12-01", 1800, { workouts: 1 });
    const slots = buildWeekSlots(week);
    expect(slots.every((s) => s.past)).toBe(true);
    expect(slots.filter((s) => s.workouts > 0).length).toBeGreaterThan(0);
    expect(lastPastIndex(slots)).toBe(6);
  });

  it("treats a day with no food log as not logged and clamps bad numbers", () => {
    const slots = buildWeekSlots([{ ...day("2026-12-07", 0), caloriesBurned: Number.NaN }]);
    expect(slots[0]).toMatchObject({ logged: false, burned: 0 });
  });

  it("returns nothing for an empty or missing history", () => {
    expect(buildWeekSlots([])).toEqual([]);
    expect(buildWeekSlots(null)).toEqual([]);
    expect(lastPastIndex([])).toBe(0);
  });
});

describe("chartCeiling", () => {
  it("rounds above the tallest mark", () => {
    expect(chartCeiling([1840, 2010, 1950])).toBe(2500);
    expect(chartCeiling([11280, 6120])).toBe(15000);
    expect(chartCeiling([0, 0])).toBe(1);
    expect(chartCeiling([])).toBe(1);
  });
});

describe("slotAt", () => {
  it("maps a pointer to a column, mirrored for right-to-left", () => {
    expect(slotAt(0, 280, 7)).toBe(0);
    expect(slotAt(279, 280, 7)).toBe(6);
    expect(slotAt(500, 280, 7)).toBe(6);
    expect(slotAt(-20, 280, 7)).toBe(0);
    expect(slotAt(0, 280, 7, true)).toBe(6);
    expect(slotAt(10, 0, 7)).toBe(0);
  });
});
