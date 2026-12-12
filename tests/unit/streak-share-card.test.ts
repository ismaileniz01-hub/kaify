import { describe, expect, it } from "vitest";
import { cardTrail, numberSize, trailProgress } from "@/lib/streak/share-card";

describe("streak share card", () => {
  it("measures progress from the current Kai level to the next", () => {
    expect(trailProgress(0)).toBe(0);
    expect(trailProgress(23)).toBeCloseTo(23 / 31);
    expect(trailProgress(31)).toBe(0);
    expect(trailProgress(46)).toBeCloseTo(15 / 30);
    expect(trailProgress(90)).toBeCloseTo(29 / 59);
    expect(trailProgress(120)).toBe(1);
    expect(trailProgress(500)).toBe(1);
    expect(trailProgress(-4)).toBe(0);
  });

  it("lights the run up to the marker and names the next level", () => {
    const start = cardTrail(0);
    expect(start.lit).toBe(0);
    expect(start.here).toEqual(start.start);
    expect(start.ticks.every((t) => !t.lit)).toBe(true);
    expect([start.fromLevel, start.toLevel]).toEqual([1, 2]);

    const mid = cardTrail(23);
    expect(mid.lit).toBeGreaterThan(0);
    expect(mid.lit).toBeLessThan(mid.length);
    expect(mid.ticks.some((t) => t.lit)).toBe(true);

    const top = cardTrail(150);
    expect(top.lit).toBeCloseTo(top.length, 0);
    expect(top.here).toEqual(top.end);
    expect([top.fromLevel, top.toLevel]).toEqual([4, null]);
  });

  it("shrinks the big number as digits grow", () => {
    expect(numberSize(7, "poster")).toBe(176);
    expect(numberSize(23, "poster")).toBe(176);
    expect(numberSize(123, "poster")).toBeLessThan(176);
    expect(numberSize(1234, "poster")).toBeLessThan(numberSize(123, "poster"));
    expect(numberSize(23, "kai")).toBeLessThan(numberSize(23, "poster"));
  });
});
