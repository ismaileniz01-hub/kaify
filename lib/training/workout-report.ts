import { z } from "zod";
import { ISSUES } from "@/lib/form-coach/issues";
import { EXERCISES } from "@/lib/form-coach/exercises";
import type { IssueId } from "@/lib/form-coach/types";
import { cleanOf, doneOf, issuesOf, isTimed, type WorkoutRun } from "./workout-run";

/**
 * What Alex learns about a workout. Only known keys and numbers are accepted, and the server writes the note
 * itself, so no text from a client ever reaches the model.
 */
const exerciseKey = z.string().max(120).refine((key) => Object.hasOwn(EXERCISES, key.replace(/^library\.ex\./, "")));
const issue = z.string().refine((id): id is IssueId => Object.hasOwn(ISSUES, id));

export const workoutReportSchema = z.object({
  minutes: z.number().int().min(1).max(600),
  items: z
    .array(
      z.object({
        exerciseKey,
        /** The planned exercise, when another one was done. */
        instead: exerciseKey.optional(),
        planned: z.number().int().min(1).max(10),
        /** Seconds instead, for exercises that are held. */
        reps: z.array(z.number().int().min(0).max(600)).max(10),
        loadKg: z.number().min(0).max(500),
        /** Share of clean reps, 0-100. */
        clean: z.number().int().min(0).max(100).nullable(),
        fix: z.array(issue).max(2),
      }),
    )
    .max(16),
  /** Sets of cardio and of exercises that the library does not know. */
  others: z.number().int().min(0).max(60),
});
export type WorkoutReport = z.infer<typeof workoutReportSchema>;

export function toReport(run: WorkoutRun, minutes: number): WorkoutReport {
  const known = run.exercises.filter(({ key }) => key !== null).slice(0, 16);
  return {
    minutes: Math.min(600, Math.max(1, minutes)),
    items: known.map((exercise) => {
      const sets = doneOf(run, exercise.id);
      return {
        exerciseKey: exercise.key!,
        ...(exercise.planned && exercise.planned !== exercise.key ? { instead: exercise.planned } : {}),
        planned: exercise.sets,
        reps: sets.map(({ reps, seconds }) => Math.min(600, isTimed(exercise.key) ? Math.round(seconds) : reps)),
        loadKg: Math.max(0, ...sets.map(({ loadKg }) => loadKg)),
        clean: cleanOf(sets),
        fix: issuesOf(sets).slice(0, 2),
      };
    }),
    others: run.exercises.filter(({ key }) => key === null).reduce((sum, { id }) => sum + doneOf(run, id).length, 0),
  };
}

/** About 90 tokens. It is sent with every message to a coach, so it has to stay this short. */
export const NOTE_MAX = 320;
const CLEAN_ENOUGH = 85;

const short = (key: string) => key.split(".").at(-1)!;
const sameReps = (reps: number[]) => reps.every((count) => count === reps[0]);

/**
 * The workout as compact JSON, for example
 * {"d":"2026-12-17","min":42,"sets":"9/10","ex":["bench_press 3x8@60 clean82 fix:elbows_flare"],"skip":["lunge"]}
 * Good exercises are dropped first when it gets too long: the problems are what Alex has to know.
 */
export function coachNote(report: WorkoutReport, day: string): string {
  const done = report.items.filter(({ reps }) => reps.length > 0);
  const lines = done.map((item) => {
    const reps = sameReps(item.reps) ? `${item.reps.length}x${item.reps[0]}` : item.reps.join(",");
    const parts = [
      `${short(item.exerciseKey)} ${reps}${isTimed(item.exerciseKey) ? "s" : ""}${item.loadKg > 0 ? `@${Math.round(item.loadKg * 10) / 10}` : ""}`,
      ...(item.reps.length < item.planned ? [`of${item.planned}`] : []),
      ...(item.clean === null ? [] : [`clean${item.clean}`]),
      ...(item.fix.length > 0 ? [`fix:${item.fix.join("+")}`] : []),
    ];
    return { text: parts.join(" "), isGood: item.fix.length === 0 && (item.clean ?? 100) >= CLEAN_ENOUGH };
  });
  const skipped = report.items.filter(({ reps }) => reps.length === 0).map(({ exerciseKey: key }) => short(key));
  const swapped = done.flatMap((item) => (item.instead ? [`${short(item.instead)}>${short(item.exerciseKey)}`] : []));
  const sets = done.reduce((sum, { reps }) => sum + reps.length, 0) + report.others;
  const planned = report.items.reduce((sum, item) => sum + item.planned, 0) + report.others;
  const write = (kept: typeof lines, left: number) =>
    JSON.stringify({
      d: day,
      min: report.minutes,
      sets: `${sets}/${planned}`,
      ex: [...kept.map(({ text }) => text), ...(left > 0 ? [`+${left} more`] : [])],
      ...(skipped.length > 0 ? { skip: skipped.slice(0, 4) } : {}),
      ...(swapped.length > 0 ? { swap: swapped.slice(0, 3) } : {}),
    });
  const kept = [...lines];
  while (kept.length > 0 && write(kept, lines.length - kept.length).length > NOTE_MAX) {
    const good = kept.findLastIndex(({ isGood }) => isGood);
    kept.splice(good >= 0 ? good : kept.length - 1, 1);
  }
  return write(kept, lines.length - kept.length);
}
