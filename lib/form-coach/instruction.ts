import { EXERCISES, type ExerciseSpec } from "./exercises";
import { ISSUES } from "./issues";
import { MEASURED } from "./measured";
import { PATTERNS, type Pattern } from "./patterns";
import { SIGNALS } from "./signals";
import { EASY_TO_MISS, TOLERANCES } from "./tolerances";
import type {
  BreathId, CameraView, Detection, IssueId, Landmark, MuscleId, PatternId, PatternMode, RepRule,
  Severity, SignalDef, SignalId, TempoId, TrackingLevel,
} from "./types";

/** Raise when exercises, patterns, issues or limits change, so old results stay comparable. */
export const INSTRUCTION_VERSION = 4;

/** One set of rules for every exercise: how to watch, when to speak, how to score. */
export const SESSION_RULES = {
  /** A landmark counts as seen from this confidence on. */
  minLandmarkConfidence: 0.6,
  /** Below this share of readable frames the set gets no score. */
  minVisibility: 0.7,
  /** Stand still this long at the start; resting values are measured here. */
  calibrationSeconds: 1.2,
  calibrationFrames: 8,
  /** A mistake must last this long inside a rep, so one noisy frame never counts. */
  minIssueMs: 150,
  /**
   * Share of the start→turn range that makes a movement count as a rep. Machines differ,
   * and a half rep has to be counted to be corrected.
   */
  countFrom: 0.45,
  /** The last part of the range that counts as "near the end" for checks with `at`. */
  endZone: 0.25,
  /** Share of the range that may be missing before the rep is "too short". People and machines differ by up to a quarter. */
  reachTolerance: 0.25,
  /** Speak after the same mistake in this many reps in a row; "stop" speaks at once. */
  repsBeforeCue: 2,
  /** A correction is gentle at first. Still wrong after this many reps in a row, it becomes firm. */
  repsBeforeFirm: 5,
  secondsBetweenCues: 6,
  secondsBetweenTips: 15,
  /** A mistake turns the body red on the screen once it has lasted this long. */
  minLiveMs: 250,
  /** A dangerous one is spoken the first time, so it has to be clearer than that. */
  minStopMs: 400,
  /** A mistake is reported after the set only from this share of reps and this many reps. */
  reportShare: 0.3,
  reportMinReps: 2,
  /** More corrections than this at once help nobody. */
  maxReportedIssues: 2,
  minRepsForScore: 3,
  /**
   * The limits are starting values. Until they are checked against recorded sets,
   * the app shows no score and never suggests a harder set.
   */
  limitsAreProven: false as boolean,
  /** score = 100 - sum(penalty x share of reps with the mistake), never below 0. */
  penalty: { stop: 60, fix: 35, tip: 15 } satisfies Record<Severity, number>,
} as const;

export type Check = { id: IssueId; severity: Severity; detect: Detection };

/** Everything the analyser needs for one exercise, with all lookups done. */
export type Instruction = {
  version: number;
  key: string;
  pattern: PatternId;
  level: TrackingLevel;
  view: CameraView;
  mode: PatternMode;
  rep: RepRule | null;
  hold: NonNullable<Pattern["hold"]> | null;
  /** The joint whose angle is shown during and after the set. */
  angle: SignalId | null;
  /** Turn the picture until the head is at the top before looking for the pose. */
  lying: boolean;
  /** Mistakes the camera checks, most important first. */
  checks: Check[];
  /** Known mistakes it must not judge. Show them as a reminder instead. */
  notChecked: IssueId[];
  issues: IssueId[];
  signals: SignalId[];
  /** Body points that must be visible before the set may start. */
  landmarks: Landmark[];
  muscles: { main: MuscleId[]; helpers: MuscleId[] };
  breath: BreathId;
  tempo: TempoId;
  /** Key of the written guide in text/<lang>.json. */
  textKey: string;
};

const PREFIX = "library.ex.";

/** Accepts "library.ex.gym.bench_press" or "gym.bench_press". */
export function toFormKey(exerciseKey: string): string {
  return exerciseKey.startsWith(PREFIX) ? exerciseKey.slice(PREFIX.length) : exerciseKey;
}

/** Can this exercise, seen from this side, really show the mistake? */
function canJudge(detect: Detection, spec: ExerciseSpec, pattern: Pattern): boolean {
  if (spec.level === "timer") return false;
  // Range and speed come from the rep signal itself, so they survive blocking equipment.
  if (detect.by !== "signal") return pattern.mode === "reps";
  if (spec.level === "count") return false;
  if (detect.views && !detect.views.includes(spec.view)) return false;
  return (detect.during === undefined && detect.at === undefined) || pattern.mode === "reps";
}

export function landmarksOf(id: SignalId): Landmark[] {
  const def: SignalDef = SIGNALS[id];
  switch (def.kind) {
    case "angle": return [def.a, def.b, def.c];
    case "gap": return [def.a, def.b, ...def.per];
    case "offset": return [def.point, def.from, def.to];
    case "along": return [def.a, def.b, def.from, def.to];
    case "back": return ["shoulder", "hip"];
    case "swing": return ["shoulder", "elbow", "hip"];
    case "travel": return [def.point, "shoulder", "hip"];
    case "sideDiff": return landmarksOf(def.of as SignalId);
    default: return [def.from, def.to];
  }
}

/** Puts the limit measured for this exercise in place of the general one. */
function tolerate(detect: Detection | null, limit: number | null | undefined): Detection | null {
  if (limit === undefined || !detect || detect.by === "time") return detect;
  if (limit === null) return null;
  if (detect.by === "reach") return { ...detect, missing: limit };
  return { ...detect, limit: "above" in detect.limit ? { above: limit } : { below: limit } };
}

const unique = <T,>(values: T[]): T[] => [...new Set(values)];

export function getInstruction(exerciseKey: string): Instruction | null {
  const key = toFormKey(exerciseKey);
  if (!Object.hasOwn(EXERCISES, key)) return null;
  const spec = EXERCISES[key];
  const base: Pattern = PATTERNS[spec.pattern];
  const measured = MEASURED[key];
  const pattern: Pattern = measured
    ? {
        ...base,
        angle: measured.angle ?? base.angle,
        rep: base.rep && { ...base.rep, ...measured.rep },
        detect: { ...base.detect, ...measured.detect },
      }
    : base;

  const checks: Check[] = [];
  const notChecked: IssueId[] = [];
  for (const id of spec.issues) {
    const own = pattern.detect?.[id];
    const detect = tolerate(own === undefined ? ISSUES[id].detect : own, TOLERANCES[key]?.[id]);
    if (detect && canJudge(detect, spec, pattern)) {
      checks.push({ id, severity: ISSUES[id].severity, detect });
      if (EASY_TO_MISS[key]?.includes(id)) notChecked.push(id);
    } else {
      notChecked.push(id);
    }
  }

  const main = pattern.rep?.signal ?? pattern.hold?.signal;
  const angle = pattern.angle ?? (main && SIGNALS[main].kind === "angle" ? main : null);

  const signals = unique([
    ...(angle && spec.level !== "timer" ? [angle] : []),
    ...(pattern.rep && spec.level !== "timer" ? [pattern.rep.signal] : []),
    ...(pattern.hold ? [pattern.hold.signal] : []),
    ...checks.flatMap(({ detect }) => (detect.by === "signal" ? [detect.signal] : [])),
  ]);

  return {
    version: INSTRUCTION_VERSION,
    key,
    pattern: spec.pattern,
    level: spec.level,
    view: spec.view,
    mode: pattern.mode,
    rep: pattern.rep ?? null,
    hold: pattern.hold ?? null,
    angle,
    lying: pattern.lying === true,
    checks,
    notChecked,
    issues: spec.issues,
    signals,
    landmarks: unique(signals.flatMap(landmarksOf)),
    muscles: spec.muscles,
    breath: spec.breath ?? pattern.breath,
    tempo: pattern.tempo,
    textKey: spec.textOf ?? key,
  };
}
