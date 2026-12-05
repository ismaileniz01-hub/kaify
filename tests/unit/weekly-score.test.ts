/**
 * K-097: the weekly goal wanted 5 workouts per day, so a perfect week showed
 * about 60%; Leo body scans are stored as "score" messages but the weekly
 * reader asked only for "analysis", so bodyScore was always 0.
 */
import { describe, expect, it } from "vitest";
import { computeWeeklyGoalPercent } from "@/lib/services/analytics.service";
import { readLeoAnalysisMessages } from "@/lib/repositories/analytics-read.repository";

describe("weekly goal percent (K-097)", () => {
  const day = (cal: number, workouts: number) => ({
    calorie_goal: 2000,
    calories_consumed: cal,
    workouts_completed: workouts,
  });

  it("a week on calorie target with every planned workout is 100%", () => {
    const week = [day(2000, 1), day(2000, 0), day(2000, 1), day(2000, 0), day(2000, 1)];
    expect(computeWeeklyGoalPercent(week, 3)).toBe(100);
  });

  it("uses the user's training target and defaults to 3", () => {
    const week = [day(2000, 1), day(2000, 1)];
    expect(computeWeeklyGoalPercent(week, 4)).toBe(75);
    expect(computeWeeklyGoalPercent(week, null)).toBe(83);
  });

  it("nothing logged is 0", () => {
    expect(computeWeeklyGoalPercent([day(0, 0)], 3)).toBe(0);
  });
});

describe("Leo body scans reach the weekly score (K-097)", () => {
  it("reads score messages, not only analysis", async () => {
    const calls: [string, unknown[]][] = [];
    const chain: Record<string, (...args: unknown[]) => unknown> = {};
    for (const name of ["from", "select", "eq", "in", "gte", "lt"]) {
      chain[name] = (...args: unknown[]) => {
        calls.push([name, args]);
        return name === "lt" ? Promise.resolve({ data: [], error: null }) : chain;
      };
    }
    await readLeoAnalysisMessages(chain as never, "u1", "2026-12-01", "2026-12-05");
    const types = calls.find(([name, args]) => name === "in" && args[0] === "message_type");
    expect(types?.[1][1]).toEqual(expect.arrayContaining(["score", "analysis"]));
    expect(calls).not.toContainEqual(["eq", ["message_type", "analysis"]]);
  });
});
