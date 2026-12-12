import { describe, expect, it } from "vitest";
import { cardTrail, dailyWorkout, goalProgress, numberSize } from "@/lib/streak/share-card";

describe("streak share card", () => {
  it("reads today's goal percent as 0–1", () => {
    expect(goalProgress(72)).toBeCloseTo(0.72);
    expect(goalProgress(0)).toBe(0);
    expect(goalProgress(140)).toBe(1);
    expect(goalProgress(-5)).toBe(0);
    expect(goalProgress(null)).toBe(0);
    expect(goalProgress(undefined)).toBe(0);
    expect(goalProgress(Number.NaN)).toBe(0);
  });

  it("lights the road up to the marker", () => {
    const none = cardTrail(0);
    expect(none.lit).toBe(0);
    expect(none.here).toEqual(none.start);
    expect(none.ticks.every((t) => !t.lit)).toBe(true);

    const mid = cardTrail(0.72);
    expect(mid.lit).toBeGreaterThan(0);
    expect(mid.lit).toBeLessThan(mid.length);
    expect(mid.ticks.filter((t) => t.lit)).toHaveLength(7);

    const full = cardTrail(1);
    expect(full.lit).toBeCloseTo(full.length, 0);
    expect(full.here).toEqual(full.end);
    expect(cardTrail(Number.NaN).progress).toBe(0);
  });

  it("shows today's workout against a target of one", () => {
    expect(dailyWorkout(0)).toBe("0/1");
    expect(dailyWorkout(1)).toBe("1/1");
    expect(dailyWorkout(3)).toBe("1/1");
    expect(dailyWorkout(null)).toBe("–/1");
  });

  it("shrinks the big number as digits grow", () => {
    expect(numberSize(23, "poster")).toBe(176);
    expect(numberSize(123, "poster")).toBeLessThan(176);
    expect(numberSize(1234, "poster")).toBeLessThan(numberSize(123, "poster"));
    expect(numberSize(23, "kai")).toBeLessThan(numberSize(23, "poster"));
  });
});
