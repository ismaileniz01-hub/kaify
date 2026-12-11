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
  const source = range === "month" ? (month?.length ? month : week) : week;
  const past = source.filter((day) => day.date <= today);
  return range === "day" ? past.filter((day) => day.date === today) : past;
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
