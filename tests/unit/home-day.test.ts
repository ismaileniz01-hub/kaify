import { describe, expect, it } from "vitest";
import { daypartFor, share, todayChecklist, weekStrip } from "@/lib/home/home-day";

describe("home day helpers", () => {
  it("names the part of the day", () => {
    expect(daypartFor(4)).toBe("night");
    expect(daypartFor(5)).toBe("morning");
    expect(daypartFor(12)).toBe("afternoon");
    expect(daypartFor(17)).toBe("evening");
    expect(daypartFor(22)).toBe("night");
  });

  it("lights only the days inside the current streak run", () => {
    const now = new Date(2026, 11, 12, 10);
    const dots = weekStrip(now, "2026-12-11", 3);
    expect(dots.map((d) => d.iso)).toEqual([
      "2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12",
    ]);
    expect(dots.map((d) => d.lit)).toEqual([false, false, false, true, true, true, false]);
    expect(dots[6].today).toBe(true);
    expect(weekStrip(now, null, 0).some((d) => d.lit)).toBe(false);
    expect(weekStrip(new Date(2026, 0, 2), "2026-01-02", 3).map((d) => d.lit).slice(-3)).toEqual([true, true, true]);
  });

  it("ticks the basics from today's numbers", () => {
    expect(todayChecklist({ checkedIn: true, today: null }).map((i) => i.done)).toEqual([
      true, false, false, false,
    ]);
    const today = {
      calories: 300, calorieGoal: 2000, proteinG: 0, proteinGoalG: 120,
      waterLiters: 0.5, waterGoalLiters: 2.5, workouts: 0, workoutsTarget: 4,
    };
    expect(todayChecklist({ checkedIn: false, today }).map((i) => i.done)).toEqual([
      false, true, false, true,
    ]);
  });

  it("shares a value against its goal", () => {
    expect(share(50, 100)).toBe(0.5);
    expect(share(150, 100)).toBe(1);
    expect(share(5, 0)).toBeNull();
  });
});
