import { describe, expect, it, vi } from "vitest";
import {
  largestSourcePerDay,
  localDayWindows,
  zonedMidnightMs,
} from "@/lib/health/aggregate-samples";
import { maxStepsByDate } from "@/lib/health/step-merge";

const hours = (w: { startIso: string; endIso: string }) =>
  (Date.parse(w.endIso) - Date.parse(w.startIso)) / 3_600_000;

describe("local day windows (4a: the phone's own calendar day)", () => {
  it("cuts Istanbul days at local midnight", () => {
    const days = localDayWindows(new Date("2026-12-22T21:30:00Z"), "Europe/Istanbul", 7);
    expect(days).toHaveLength(7);
    // 00:30 on Dec 23 in Istanbul is already the 23rd.
    expect(days[6]).toEqual({
      date: "2026-12-23",
      startIso: "2026-12-22T21:00:00.000Z",
      endIso: "2026-12-23T21:00:00.000Z",
    });
    expect(days[0]!.date).toBe("2026-12-17");
    for (const day of days) expect(hours(day)).toBe(24);
  });

  it("makes the spring-forward day 23 hours and the fall-back day 25 hours", () => {
    const spring = localDayWindows(new Date("2026-03-09T15:00:00Z"), "America/New_York", 3);
    expect(spring.map((d) => [d.date, hours(d)])).toEqual([
      ["2026-03-07", 24],
      ["2026-03-08", 23],
      ["2026-03-09", 24],
    ]);
    const fall = localDayWindows(new Date("2026-11-02T15:00:00Z"), "America/New_York", 3);
    expect(fall.map((d) => [d.date, hours(d)])).toEqual([
      ["2026-10-31", 24],
      ["2026-11-01", 25],
      ["2026-11-02", 24],
    ]);
  });

  it("handles half-hour zones and zones whose midnight does not exist", () => {
    const kolkata = localDayWindows(new Date("2026-12-22T20:00:00Z"), "Asia/Kolkata", 1);
    expect(kolkata[0]!.startIso).toBe("2026-12-22T18:30:00.000Z");
    // Chile moves 00:00 to 01:00 on 2026-09-06: the day starts at 01:00 local.
    expect(new Date(zonedMidnightMs("2026-09-06", "America/Santiago")).toISOString()).toBe(
      "2026-09-06T04:00:00.000Z",
    );
  });

  it("days touch end to end with no gap or overlap", () => {
    const days = localDayWindows(new Date("2026-11-03T12:00:00Z"), "Europe/London", 7);
    for (let i = 1; i < days.length; i++) {
      expect(days[i]!.startIso).toBe(days[i - 1]!.endIso);
    }
  });
});

describe("raw-sample fallback (no double counting)", () => {
  it("keeps the larger of iPhone and Watch instead of adding them", () => {
    const rows = largestSourcePerDay(
      [
        { startDate: "2026-12-22T08:00:00Z", value: 3000, sourceId: "iphone" },
        { startDate: "2026-12-22T12:00:00Z", value: 2000, sourceId: "iphone" },
        { startDate: "2026-12-22T08:00:00Z", value: 4500, sourceId: "watch" },
        { startDate: "2026-12-21T08:00:00Z", value: 7000, sourceId: "watch" },
      ],
      "UTC",
    );
    expect(rows).toEqual([
      { date: "2026-12-21", steps: 7000 },
      { date: "2026-12-22", steps: 5000 },
    ]);
  });

  it("ignores samples that name no source", () => {
    expect(largestSourcePerDay([{ startDate: "2026-12-22T08:00:00Z", value: 900 }], "UTC")).toEqual([]);
  });
});

describe("server merge across sources (3a)", () => {
  it("takes the highest value per day, never the sum", () => {
    const merged = maxStepsByDate([
      { entry_date: "2026-12-22", steps: 6200 },
      { entry_date: "2026-12-22", steps: 8100 },
      { entry_date: "2026-12-21", steps: "4000" },
      { entry_date: "2026-12-21", steps: null },
    ]);
    expect(merged.get("2026-12-22")).toBe(8100);
    expect(merged.get("2026-12-21")).toBe(4000);
  });
});

describe("readLocalStepDays", () => {
  it("asks the platform once per local day and falls back per source for a failed day", async () => {
    const { readLocalStepDays } = await import("@/lib/native/health-steps");
    const queryAggregated = vi.fn(async ({ startDate }: { startDate: string }) => {
      if (startDate === "2026-12-21T21:00:00.000Z") throw new Error("Health Connect busy");
      return { samples: [{ startDate, value: 1000 }] };
    });
    const readSamples = vi.fn(async () => ({
      samples: [
        { startDate: "2026-12-22T06:00:00Z", value: 2500, sourceId: "phone" },
        { startDate: "2026-12-22T06:00:00Z", value: 3100, sourceId: "watch" },
      ],
    }));
    const days = await readLocalStepDays(
      { queryAggregated, readSamples } as never,
      new Date("2026-12-22T10:00:00Z"),
      "Europe/Istanbul",
    );
    expect(queryAggregated).toHaveBeenCalledTimes(7);
    expect(readSamples).toHaveBeenCalledTimes(1);
    expect(days).toHaveLength(7);
    expect(days.find((d) => d.date === "2026-12-22")).toEqual({ date: "2026-12-22", steps: 3100 });
    expect(days.find((d) => d.date === "2026-12-21")).toEqual({ date: "2026-12-21", steps: 1000 });
  });
});
