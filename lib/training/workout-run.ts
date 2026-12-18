import { EXERCISES } from "@/lib/form-coach/exercises";
import { PATTERNS } from "@/lib/form-coach/patterns";
import type { AdviceId, IssueId, SetResult } from "@/lib/form-coach/types";

/** One line of the workout that is being done now. */
export type RunExercise = {
  id: string;
  /** Key in the exercise library, or null for something it does not know. */
  key: string | null;
  /** The key that was planned, when it was swapped. */
  planned: string | null;
  name: string;
  sets: number;
  /** Planned reps of a set, 0 for "as many as possible" and for work by the clock. */
  reps: number;
  /** Planned seconds of a set, for cardio and holds; 0 otherwise. */
  seconds: number;
  loadKg: number;
};

export type DoneSet = {
  reps: number;
  seconds: number;
  loadKg: number;
  /** What the camera saw; null without it, or when it could not judge the form. */
  clean: number | null;
  issues: IssueId[];
  /** Only with a mistake: what the result of the set says to do about it. */
  advice?: AdviceId;
};

export type WorkoutRun = {
  startedAt: number;
  exercises: RunExercise[];
  done: Record<string, DoneSet[]>;
};

/** A run left open longer than this is another day's workout. */
const KEEP_MS = 10 * 60 * 60 * 1000;
export const MAX_SETS = 10;

export const clock = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

export const doneOf = (run: WorkoutRun, id: string): DoneSet[] => run.done[id] ?? [];
export const isFinished = (run: WorkoutRun, { id, sets }: RunExercise): boolean => doneOf(run, id).length >= sets;
export const nextOpen = (run: WorkoutRun, after?: string): RunExercise | null => {
  const from = run.exercises.findIndex(({ id }) => id === after) + 1;
  const order = [...run.exercises.slice(from), ...run.exercises.slice(0, from)];
  return order.find((exercise) => exercise.id !== after && !isFinished(run, exercise)) ?? null;
};

/** The result of a camera set as it is kept for the summary. */
export function toDoneSet(result: SetResult, loadKg: number): DoneSet {
  const isJudged = result.advice !== "not_enough_data" && result.level !== "timer" && result.reps.counted > 0;
  return {
    reps: result.reps.counted,
    seconds: result.seconds,
    loadKg,
    clean: isJudged ? result.reps.clean : null,
    issues: result.issues.map(({ id }) => id),
    ...(result.issues.length > 0 ? { advice: result.advice } : {}),
  };
}

/** After a set with a mistake nobody praises it or asks for everything: the advice comes first, then the cue. */
export const correctionOf = (set: DoneSet | undefined): { advice: AdviceId; cue: IssueId } | null =>
  set?.advice && set.issues[0] ? { advice: set.advice, cue: set.issues[0] } : null;

export const addSet = (run: WorkoutRun, id: string, set: DoneSet): WorkoutRun => ({
  ...run,
  done: { ...run.done, [id]: [...doneOf(run, id), set].slice(0, MAX_SETS) },
});

/** Corrects the last set, for example when the camera missed a rep. */
export const changeLastSet = (run: WorkoutRun, id: string, change: Partial<DoneSet>): WorkoutRun => {
  const sets = doneOf(run, id);
  const last = sets.at(-1);
  if (!last) return run;
  const next = { ...last, ...change };
  if (next.clean !== null) next.clean = Math.min(next.clean, next.reps);
  return { ...run, done: { ...run.done, [id]: [...sets.slice(0, -1), next] } };
};

/** Puts another exercise in the place of one that cannot be done today. Work already done stays. */
export const swapInRun = (run: WorkoutRun, id: string, key: string, loadKg = 0): WorkoutRun => ({
  ...run,
  exercises: run.exercises.map((exercise) =>
    exercise.id === id && doneOf(run, id).length === 0
      ? { ...exercise, key, planned: exercise.planned ?? exercise.key, loadKg }
      : exercise,
  ),
});

export type Verdict = "perfect" | "strong" | "good" | "started";
export type RunSummary = {
  sets: number;
  plannedSets: number;
  reps: number;
  /** Share of clean reps among the judged ones, 0-100; null when nothing was judged. */
  clean: number | null;
  loadKg: number;
  minutes: number;
  verdict: Verdict;
  /** Position of the exercise that went best. */
  best: RunExercise | null;
  /** The mistake that was seen most, and where. */
  fix: { issue: IssueId; exercise: RunExercise } | null;
};

const CLEAN_FROM = 85;
const MOST = 0.6;

export const cleanOf = (sets: DoneSet[]): number | null => {
  const judged = sets.filter((set) => set.clean !== null && set.reps > 0);
  const reps = judged.reduce((sum, set) => sum + set.reps, 0);
  return reps === 0 ? null : Math.round((100 * judged.reduce((sum, set) => sum + (set.clean ?? 0), 0)) / reps);
};

export function issuesOf(sets: DoneSet[]): IssueId[] {
  const times = new Map<IssueId, number>();
  for (const issue of sets.flatMap((set) => set.issues)) times.set(issue, (times.get(issue) ?? 0) + 1);
  return [...times].sort((a, b) => b[1] - a[1]).map(([issue]) => issue);
}

export function summarizeRun(run: WorkoutRun, now: number): RunSummary {
  const all = run.exercises.flatMap(({ id }) => doneOf(run, id));
  const plannedSets = run.exercises.reduce((sum, { sets }) => sum + sets, 0);
  const counted = run.exercises.reduce((sum, exercise) => sum + Math.min(exercise.sets, doneOf(run, exercise.id).length), 0);
  const clean = cleanOf(all);
  const share = plannedSets === 0 ? 0 : counted / plannedSets;
  const verdict: Verdict =
    share >= 1 ? (clean === null || clean >= CLEAN_FROM ? "perfect" : "strong") : share >= MOST ? "good" : "started";
  const rated = run.exercises
    .map((exercise) => ({ exercise, sets: doneOf(run, exercise.id) }))
    .filter(({ exercise, sets }) => sets.length >= Math.min(2, exercise.sets) && sets.length > 0)
    .map((entry) => ({ ...entry, clean: cleanOf(entry.sets) }));
  const best = rated.filter((entry) => entry.clean !== null).sort((a, b) => (b.clean ?? 0) - (a.clean ?? 0))[0];
  const faults = rated
    .flatMap(({ exercise, sets }) =>
      issuesOf(sets).map((issue) => ({ issue, exercise, times: sets.filter((set) => set.issues.includes(issue)).length })),
    )
    .sort((a, b) => b.times - a.times)[0];
  return {
    sets: all.length,
    plannedSets,
    reps: all.reduce((sum, set) => sum + set.reps, 0),
    clean,
    loadKg: Math.round(all.reduce((sum, set) => sum + set.reps * set.loadKg, 0)),
    minutes: Math.max(1, Math.round((now - run.startedAt) / 60_000)),
    // "All reps clean" is only said when the camera judged some.
    verdict: verdict === "perfect" && clean === null ? "strong" : verdict,
    best: best && (best.clean ?? 0) >= CLEAN_FROM ? best.exercise : null,
    fix: faults ? { issue: faults.issue, exercise: faults.exercise } : null,
  };
}

/** Heavy work with many muscles needs the longest rest. */
const ISOLATION = /curl|raise|fly|extension|kickback|crossover|pushdown|crunch|face_pull|pec_deck|shrug|abduction|calf|twist|sit_up|pullover|pinch/;

/** Held or done at a steady pace, so seconds count and not reps. */
export function isTimed(key: string | null): boolean {
  const info = key ? EXERCISES[key.replace("library.ex.", "")] : undefined;
  return info !== undefined && ["hold", "steady"].includes(PATTERNS[info.pattern].mode);
}

export function restSecondsFor({ key, seconds }: RunExercise): number {
  if (seconds > 0 || isTimed(key)) return 45;
  return key && ISOLATION.test(key) ? 60 : 90;
}

const LOADS = "kaify-last-loads";

/** The weight used last time on this device, so it does not have to be typed again. */
export function lastLoad(key: string | null): number {
  if (!key) return 0;
  try {
    return (JSON.parse(localStorage.getItem(LOADS) ?? "{}") as Record<string, number>)[key] ?? 0;
  } catch {
    return 0;
  }
}

export function saveLoad(key: string | null, loadKg: number): void {
  if (!key) return;
  try {
    const all = JSON.parse(localStorage.getItem(LOADS) ?? "{}") as Record<string, number>;
    localStorage.setItem(LOADS, JSON.stringify({ ...all, [key]: loadKg }));
  } catch {
    // Only a convenience.
  }
}

const KEY = "kaify-workout-run";

/** An unfinished workout survives closing the app. It stays on this device. */
export function loadRun(source: string, now = Date.now()): WorkoutRun | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as { source: string; run: WorkoutRun } | null;
    return saved?.source === source && now - saved.run.startedAt < KEEP_MS ? saved.run : null;
  } catch {
    return null;
  }
}

export function saveRun(source: string, run: WorkoutRun | null): void {
  try {
    if (run) localStorage.setItem(KEY, JSON.stringify({ source, run }));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage blocked: the workout lasts as long as the screen.
  }
}

/** "8-12" means at least 8; "30 min" is work by the clock; "failure" has no number. */
export function readDose(sets: string | number | undefined, reps: string | number | undefined): Pick<RunExercise, "sets" | "reps" | "seconds"> {
  const count = Math.min(MAX_SETS, Math.max(1, Number.parseInt(String(sets ?? ""), 10) || 1));
  const text = String(reps ?? "").toLowerCase();
  const number = Number.parseInt(text, 10) || 0;
  if (/\d\s*(min|dk|dak|мин|分|분|मि)/.test(text)) return { sets: count, reps: 0, seconds: Math.min(7200, number * 60) };
  if (/\d\s*(s|sn|sec|san|сек|秒|초)/.test(text)) return { sets: count, reps: 0, seconds: Math.min(600, number) };
  return { sets: count, reps: Math.min(50, number), seconds: 0 };
}
