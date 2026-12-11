import type { HomeTodayDTO } from "./today";

export type Daypart = "morning" | "afternoon" | "evening" | "night";

/** Morning 05–11, afternoon 12–16, evening 17–21, night otherwise. */
export function daypartFor(hour: number): Daypart {
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 22) return "evening";
  return "night";
}

function isoDay(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function shiftDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return isoDay(new Date(y, m - 1, d + days));
}

export type WeekDot = { iso: string; lit: boolean; today: boolean };

/**
 * The last seven days ending today. A day is lit when it falls inside the
 * current streak run (which ends on the last check-in), so the strip only
 * shows what the streak already proves.
 */
export function weekStrip(
  now: Date,
  lastCheckInDate: string | null,
  currentStreak: number,
): WeekDot[] {
  const today = isoDay(now);
  const runEnd = lastCheckInDate;
  const runStart =
    runEnd && currentStreak > 0 ? shiftDays(runEnd, -(currentStreak - 1)) : null;
  return Array.from({ length: 7 }, (_, i) => {
    const iso = shiftDays(today, i - 6);
    const lit = Boolean(runStart && runEnd && iso >= runStart && iso <= runEnd);
    return { iso, lit, today: iso === today };
  });
}

export type ChecklistKind = "check_in" | "meal" | "workout" | "water";

/** Today's four basics and whether each is already done. */
export function todayChecklist(input: {
  checkedIn: boolean;
  today: HomeTodayDTO | null | undefined;
}): { kind: ChecklistKind; done: boolean }[] {
  const t = input.today;
  return [
    { kind: "check_in", done: input.checkedIn },
    { kind: "meal", done: (t?.calories ?? 0) > 0 },
    { kind: "workout", done: (t?.workouts ?? 0) > 0 },
    { kind: "water", done: (t?.waterLiters ?? 0) > 0 },
  ];
}

/** Share of a goal, 0–1, or null when there is no goal to measure against. */
export function share(value: number, goal: number): number | null {
  if (!Number.isFinite(goal) || goal <= 0) return null;
  return Math.max(0, Math.min(1, value / goal));
}
