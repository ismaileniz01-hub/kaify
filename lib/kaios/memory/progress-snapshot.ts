/**
 * Weekly progress snapshot from app data (no model call): averages from
 * analytics_daily, the best set per lift from workout set logs, the latest
 * Leo score. Coaches compare "then vs now" from these numbers only.
 */

import type { ProgressSnapshot } from "@/lib/kaios/memory/coach-memory";

export type DailyRow = {
  entry_date: string;
  weight_kg: number | null;
  calories_consumed: number | null;
  protein_g: number | null;
  workouts_completed: number | null;
  steps: number | null;
};

export type SetRow = { exercise_key: string; reps: number; load_kg: number };

/** Monday (YYYY-MM-DD) of the week that holds `date`. */
export function weekStartOf(date: string): string {
  const d = new Date(`${date}T12:00:00.000Z`);
  const day = d.getUTCDay(); // 0 = Sunday
  d.setUTCDate(d.getUTCDate() - ((day + 6) % 7));
  return d.toISOString().slice(0, 10);
}

export function addDaysToDate(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Week starts of the last `count` completed weeks before `today`, newest first. */
export function completedWeekStarts(today: string, count: number): string[] {
  const thisWeek = weekStartOf(today);
  return Array.from({ length: count }, (_, i) => addDaysToDate(thisWeek, -7 * (i + 1)));
}

function avg(values: number[]): number | null {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

const MAX_LIFTS = 4;

export function computeSnapshot(input: {
  weekStart: string;
  days: DailyRow[];
  sets: SetRow[];
  leoOverall: number | null;
}): ProgressSnapshot {
  const days = input.days;
  const logged = days.filter(
    (d) => (d.calories_consumed ?? 0) > 0 || (d.workouts_completed ?? 0) > 0 || d.weight_kg !== null,
  );
  const weights = days.map((d) => d.weight_kg).filter((w): w is number => typeof w === "number" && w > 0);
  const calories = days.map((d) => d.calories_consumed ?? 0).filter((c) => c > 0);
  const protein = days
    .filter((d) => (d.calories_consumed ?? 0) > 0)
    .map((d) => d.protein_g ?? 0);
  const steps = days.map((d) => d.steps ?? 0).filter((s) => s > 0);

  const byLift = new Map<string, { sets: number; best: SetRow }>();
  for (const set of input.sets) {
    if (!set.exercise_key || !(set.reps > 0)) continue;
    const entry = byLift.get(set.exercise_key);
    if (!entry) {
      byLift.set(set.exercise_key, { sets: 1, best: set });
      continue;
    }
    entry.sets += 1;
    const b = entry.best;
    if (set.load_kg > b.load_kg || (set.load_kg === b.load_kg && set.reps > b.reps)) entry.best = set;
  }
  const topLifts: Record<string, string> = {};
  [...byLift.entries()]
    .sort((a, b) => b[1].sets - a[1].sets || a[0].localeCompare(b[0]))
    .slice(0, MAX_LIFTS)
    .forEach(([key, { best }]) => {
      topLifts[key] = best.load_kg > 0 ? `${Math.round(best.load_kg * 10) / 10}x${best.reps}` : `${best.reps} reps`;
    });

  const round1 = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10);
  const roundInt = (n: number | null) => (n === null ? null : Math.round(n));
  return {
    weekStart: input.weekStart,
    daysLogged: logged.length,
    weightAvgKg: round1(avg(weights)),
    caloriesAvg: roundInt(avg(calories)),
    proteinAvgG: roundInt(avg(protein)),
    workouts: days.reduce((n, d) => n + Math.max(0, d.workouts_completed ?? 0), 0),
    stepsAvg: roundInt(avg(steps)),
    topLifts,
    leoOverall: input.leoOverall === null ? null : Math.round(input.leoOverall),
  };
}
