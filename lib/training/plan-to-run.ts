import { nextAlternative } from "./alternatives";
import { createExerciseMatcher, isByTheClock } from "./match-exercise";
import { isTimed, loadRun, readDose, saveRun, swapInRun, type RunExercise } from "./workout-run";

type PlannedLine = { name: string; sets?: string | number; reps?: string | number };
/** Run exercise id -> the library key chosen instead of the planned one. */
export type Swaps = Record<string, string>;

/** A number without a unit means reps, except where reps make no sense. */
function doseOf(line: PlannedLine, key: string | null): Pick<RunExercise, "sets" | "reps" | "seconds"> {
  const dose = readDose(line.sets, line.reps);
  if (dose.reps === 0) return dose;
  if (isTimed(key)) return { ...dose, seconds: dose.reps, reps: 0 };
  if (!key && isByTheClock(line.name)) return { ...dose, seconds: dose.reps * 60, reps: 0 };
  return dose;
}

/** Turns one day that Alex wrote into exercises the form check can follow. */
export function planToRun(
  lines: PlannedLine[],
  idOf: (index: number) => string,
  nameOf: (key: string) => string,
  swaps: Swaps = {},
): RunExercise[] {
  const match = createExerciseMatcher(nameOf);
  return lines.map((line, i) => {
    const id = idOf(i);
    const planned = match(line.name);
    const key = (planned && swaps[id]) || planned;
    return { id, key, planned: key === planned ? null : planned, name: line.name, ...doseOf(line, planned), loadKg: 0 };
  });
}

export const swapsOf = (exercises: RunExercise[]): Swaps =>
  Object.fromEntries(exercises.flatMap(({ id, key, planned }) => (key && planned && key !== planned ? [[id, key]] : [])));

/** The next best exercise for the same muscles; also changes a workout that is already under way. */
export function swapPlanned(source: string, { id, key, planned }: RunExercise): string | null {
  if (!key) return null;
  const next = nextAlternative(planned ?? key, key);
  const run = loadRun(source);
  if (run) saveRun(source, swapInRun(run, id, next));
  return next;
}
