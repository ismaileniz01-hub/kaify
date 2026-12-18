/**
 * Contract between the exercise instructions and the live camera form check.
 * Nothing here opens a camera or runs a pose model: this is what the analyser
 * reads before a set and what it must return after one. See docs/form-coach.md.
 */

/** Pose landmarks by name. One-sided names mean "the side facing the camera". */
export type Landmark =
  | "ear" | "shoulder" | "elbow" | "wrist" | "hand" | "hip" | "knee" | "ankle" | "heel" | "toe"
  | "leftShoulder" | "rightShoulder" | "leftWrist" | "rightWrist"
  | "leftElbow" | "rightElbow" | "leftHip" | "rightHip" | "leftKnee" | "rightKnee" | "leftAnkle" | "rightAnkle";

/**
 * How one number is computed from the landmarks of a frame.
 * - angle: the angle at `b`, 0-180 degrees
 * - tilt: direction from→to against straight up; 0 up, 90 level, 180 down
 * - lean: from→to against straight up, signed; forward (where the person faces) is positive
 * - offset: distance of `point` from the line divided by the line length; above the line is positive
 * - gap: distance a→b divided by the reference length. `y`: positive when a is higher.
 *   `forward`: positive when a is further forward. `x` and `xy` are unsigned.
 * - along: how far b lies from a in the direction from→to, divided by the length from→to.
 *   Depth does not disturb it: an elbow that points at the camera simply comes out near 0.
 * - back: distance from the hip-shoulder line to the edge of the back, in torso lengths,
 *   averaged between two heights (0 hip, 1 shoulder), less the same at two other heights.
 *   Only the side view shows it.
 * - swing: the angle of shoulder→elbow against the torso, signed; in front of the chest is positive,
 *   behind the back negative. Unlike `angle` it goes on when the elbow passes the body.
 * - travel: how far a point moved from its resting position, per torso length
 * - sideDiff: absolute left/right difference of another signal
 */
export type SignalDef =
  | { kind: "angle"; a: Landmark; b: Landmark; c: Landmark }
  | { kind: "tilt" | "lean"; from: Landmark; to: Landmark }
  | { kind: "offset"; point: Landmark; from: Landmark; to: Landmark }
  | { kind: "gap"; a: Landmark; b: Landmark; axis: "x" | "y" | "xy" | "forward"; per: readonly [Landmark, Landmark] }
  | { kind: "along"; a: Landmark; b: Landmark; from: Landmark; to: Landmark }
  | { kind: "back"; low: number; high: number; minus?: readonly [low: number, high: number] }
  | { kind: "swing" }
  | { kind: "travel"; point: Landmark }
  | { kind: "sideDiff"; of: string };

export type SignalId = keyof typeof import("./signals").SIGNALS;
export type IssueId = keyof typeof import("./issues").ISSUES;
export type PatternId = keyof typeof import("./patterns").PATTERNS;

export type CameraView = "side" | "front" | "diagonal" | "back" | "head" | "above";

/**
 * - full: reps, form checks and a score
 * - partial: reps, the checks that stay reliable, and a score marked as limited
 * - count: reps, range and tempo only, because equipment hides the body; no form score
 * - timer: a clock and the written guide only
 */
export type TrackingLevel = "full" | "partial" | "count" | "timer";

/**
 * A rep travels from `start` to `turn` and back.
 * `effort` says which half is the hard one; the other half is the controlled return.
 */
export type RepRule = {
  signal: SignalId;
  start: number;
  turn: number;
  effort: "toTurn" | "toStart";
  /** Values are changes from the calibrated resting pose. */
  relative?: true;
  /** Left and right take turns; each side counts as its own rep. */
  alternating?: true;
};

export type Limit = { below: number } | { above: number } | { outside: readonly [number, number] };

/** How the analyser decides that a mistake happened in a rep. */
export type Detection =
  /** The rep did not get within tolerance of its `start` or `turn` value. */
  | { by: "reach"; end: "start" | "turn"; missing?: number }
  /** Seconds spent in one part of the rep. */
  | { by: "time"; part: "return" | "pause" | "rep"; limit: Limit }
  /** A measurement of a signal inside the rep, or inside one half of it. */
  | {
      by: "signal";
      signal: SignalId;
      measure: "min" | "max" | "range" | "rise" | "fall";
      limit: Limit;
      during?: "effort" | "return";
      /** Look only near one end of the rep, such as at the elbows while the bar is down. */
      at?: "start" | "turn";
      /** Measure the arm or leg that is not doing the work. */
      limb?: "support";
      /** Views in which this number can be trusted. Omitted: any view. */
      views?: readonly CameraView[];
      /** Mark the part of the body that belongs to this number instead. */
      shows?: SignalId;
    };

/** stop: end the set now. fix: correct it now. tip: worth knowing, said less often. */
export type Severity = "stop" | "fix" | "tip";

export type PatternMode = "reps" | "hold" | "steady" | "timer";
export type BreathId = "push" | "pull" | "effort" | "steady" | "brace";
export type TempoId = "controlled" | "jump" | "hold" | "slow" | "rhythm" | "walk" | "climb";

export const MUSCLE_IDS = [
  "chest", "upper_chest", "lower_chest", "front_delts", "side_delts", "rear_delts", "shoulders",
  "rotator_cuff", "triceps", "biceps", "forearms", "grip", "lats", "mid_back", "upper_back",
  "traps", "lower_back", "abs", "obliques", "glutes", "side_glutes", "quads", "hamstrings",
  "inner_thighs", "hip_flexors", "calves", "deep_calves", "heart_lungs", "stabilizers",
] as const;
export type MuscleId = (typeof MUSCLE_IDS)[number];

/** Joints whose angle can be shown as a number. */
export type JointId = "elbow" | "shoulder" | "hip" | "knee";

export type AdviceId = "stop_and_check" | "lighten" | "fix_one_thing" | "keep" | "progress" | "not_enough_data";

/** What the analyser returns after a set. Only codes, never text, so it works in every language. */
export type SetResult = {
  exerciseKey: string;
  instructionVersion: number;
  level: TrackingLevel;
  reps: { counted: number; clean: number };
  /** One entry per counted rep: true when no reported mistake was in it. */
  marks: boolean[];
  seconds: number;
  /** Median seconds per rep half; null for holds and timers. */
  tempo: { effort: number; return: number } | null;
  /** Median smallest and largest angle per rep, in whole degrees; null when the rep is not an angle. */
  angle: { joint: JointId; low: number; high: number } | null;
  issues: Array<{ id: IssueId; severity: Severity; reps: number; share: number }>;
  /** Known mistakes the camera could not judge. Must be shown as "not checked". */
  notChecked: IssueId[];
  /** Share of frames in which every needed landmark was visible, 0-1. */
  visibility: number;
  /** 0-100, or null when the set cannot be judged honestly. */
  score: number | null;
  advice: AdviceId;
};
