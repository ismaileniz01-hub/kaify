/** K-029: a 3-day plan put a session on all seven days (weekday % 3). */
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { dayIndexForToday } from "@/lib/services/workout-plan.service";

const on = (isoDate: string) => new Date(`${isoDate}T12:00:00Z`);

describe("weekly training schedule (K-029)", () => {
  it("a 3-day plan trains Monday, Wednesday, Friday and rests otherwise", () => {
    // 2026-11-30 is a Monday.
    const week = ["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"];
    expect(week.map((d) => dayIndexForToday(3, on(d)))).toEqual([null, 0, null, 1, null, 2, null]);
  });

  it("training days per week equal the template's day count", () => {
    for (const n of [1, 2, 3, 4, 5, 6]) {
      const count = Array.from({ length: 7 }, (_, i) => {
        const d = new Date(Date.UTC(2026, 10, 29 + i, 12));
        return dayIndexForToday(n, d);
      }).filter((x) => x != null).length;
      expect(count).toBe(n);
    }
  });
});
