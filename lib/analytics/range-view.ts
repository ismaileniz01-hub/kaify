import type { CalorieDayDTO } from "@/lib/services/analytics.service";

export type AnalyticsRange = "day" | "week" | "month";

export type RangePoint = {
  date: string;
  consumed: number;
  goal: number;
  logged: boolean;
};

export type RangeView = {
  points: RangePoint[];
  /** Average intake over the days with food logged, or null when none are. */
  average: number | null;
  /** Intake target for the most recent day in the range. */
  goal: number;
  burned: number;
  workouts: number;
  loggedDays: number;
  /** Days in the range up to today. */
  days: number;
};

const MONTH_DAYS = 30;

/** The month history when the API sent it, else the week. */
function history(week: CalorieDayDTO[], month: CalorieDayDTO[] | undefined): CalorieDayDTO[] {
  return month?.length ? month : week;
}

/**
 * The days a range covers, oldest first, up to today. The week is the
 * calendar week the API returns; the month is the last 30 days. Future
 * days are dropped so averages only count days that have happened.
 */
export function rangeDays(
  range: AnalyticsRange,
  week: CalorieDayDTO[],
  month: CalorieDayDTO[] | undefined,
  today: string,
): CalorieDayDTO[] {
  if (range === "day") return history(week, month).filter((day) => day.date === today).slice(-1);
  if (range === "week") return week.filter((day) => day.date <= today);
  return history(week, month)
    .filter((day) => day.date <= today)
    .slice(-MONTH_DAYS);
}

/**
 * The days the range is compared with, as long as the range itself so the
 * sums line up: yesterday for the day, the same weekdays of last week for a
 * week still under way, and the 30 days before the month. Empty when the
 * history does not reach back that far.
 */
export function previousDays(
  range: AnalyticsRange,
  week: CalorieDayDTO[],
  month: CalorieDayDTO[] | undefined,
  today: string,
): CalorieDayDTO[] {
  const all = history(week, month).filter((day) => day.date <= today);
  const current = rangeDays(range, week, month, today);
  if (current.length === 0) return [];
  const before = all.filter((day) => day.date < current[0].date);
  if (range === "day") return before.slice(-1);
  if (range === "week") {
    const lastWeek = before.slice(-7);
    return lastWeek.length === 7 ? lastWeek.slice(0, current.length) : [];
  }
  return before.length >= MONTH_DAYS ? before.slice(-MONTH_DAYS) : [];
}

export function buildRangeView(days: CalorieDayDTO[], fallbackGoal: number): RangeView {
  const points = days.map((day) => ({
    date: day.date,
    consumed: Math.max(0, day.caloriesConsumed),
    goal: day.calorieGoal || fallbackGoal,
    logged: day.foodLogged,
  }));
  const logged = points.filter((p) => p.logged);
  const average = logged.length
    ? logged.reduce((sum, p) => sum + p.consumed, 0) / logged.length
    : null;
  return {
    points,
    average,
    goal: points.at(-1)?.goal ?? fallbackGoal,
    burned: days.reduce((sum, day) => sum + Math.max(0, day.caloriesBurned), 0),
    workouts: days.reduce((sum, day) => sum + Math.max(0, day.workoutsCompleted), 0),
    loggedDays: logged.length,
    days: points.length,
  };
}

/** Whole-percent change from `before` to `now`, or null when there is no base. */
export function percentChange(now: number | null, before: number | null): number | null {
  if (now == null || before == null || before <= 0) return null;
  return Math.round(((now - before) / before) * 100);
}

/**
 * Whether a change in average intake is good news: it is when the new
 * average sits closer to the target than the old one did.
 */
export function intakeChangeIsGood(now: number, before: number, goal: number): boolean {
  if (goal <= 0) return now <= before;
  return Math.abs(now - goal) <= Math.abs(before - goal);
}
