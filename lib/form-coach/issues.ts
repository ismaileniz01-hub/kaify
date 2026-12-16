import type { CameraView, Detection, Severity, SignalId } from "./types";

type Issue = {
  severity: Severity;
  /** Default detection; a pattern may replace it. Null: the camera cannot judge this. */
  detect: Detection | null;
};

type BySignal = Extract<Detection, { by: "signal" }>;
type Extra = Partial<Pick<BySignal, "during" | "at" | "limb" | "views" | "shows">>;

export const over = (signal: SignalId, measure: BySignal["measure"], above: number, extra: Extra = {}): Detection =>
  ({ by: "signal", signal, measure, limit: { above }, ...extra });
export const under = (signal: SignalId, measure: BySignal["measure"], below: number, extra: Extra = {}): Detection =>
  ({ by: "signal", signal, measure, limit: { below }, ...extra });
export const reach = (end: "start" | "turn"): Detection => ({ by: "reach", end });
const faster = (part: "return" | "pause" | "rep", below: number): Detection => ({ by: "time", part, limit: { below } });

const FRONT: Extra = { views: ["front", "back", "diagonal"] satisfies CameraView[] };
const SIDE: Extra = { views: ["side", "diagonal"] satisfies CameraView[] };

const fix = (detect: Detection | null): Issue => ({ severity: "fix", detect });
const tip = (detect: Detection | null): Issue => ({ severity: "tip", detect });
const stop = (detect: Detection | null): Issue => ({ severity: "stop", detect });

/**
 * The shared list of mistakes. Their texts (what / why / cue) live in
 * text/<lang>.json under the same id, so each correction is written once.
 *
 * Every limit is a starting value and still needs calibration on real recordings.
 */
export const ISSUES = {
  // Range of motion
  partial_depth: tip(reach("turn")),
  partial_top: tip(reach("turn")),
  partial_pull: tip(reach("turn")),
  heel_not_low: tip(reach("start")),
  no_full_stretch: tip(reach("start")),
  arms_not_straight: tip(reach("turn")),
  hips_not_open: fix(reach("turn")),
  knee_drive_short: tip(reach("turn")),
  holds_too_high: tip(over("knee", "max", 115)),

  // Speed
  // The slow first and last moments are not timed, so a lowering of one full second measures about 0.7.
  drops_fast: fix(faster("return", 0.55)),
  rushes: fix(faster("rep", 1.1)),
  no_pause: tip(faster("pause", 0.6)),
  // A bounce lasts a few hundredths of a second, less than the camera can time.
  bounces: fix(null),

  // Trunk and hips
  hips_sag: fix(under("hip_line", "min", -0.08, SIDE)),
  hips_high: fix(over("hip_line", "max", 0.1, SIDE)),
  hips_drop: fix(over("hip", "max", 125, SIDE)),
  body_breaks: fix(over("hip", "range", 18, SIDE)),
  torso_swings: fix(over("torso_tilt", "range", 11)),
  // A coach's correct rows measured 12-16 degrees.
  torso_rises: fix(over("torso_tilt", "range", 20, SIDE)),
  torso_turns: fix(over("shoulder_width", "range", 0.2)),
  leans_back: fix(under("torso_lean", "min", -10, SIDE)),
  leans_sideways: fix(over("shoulder_level", "max", 0.12, FRONT)),
  chest_drops: fix(over("torso_tilt", "max", 50, SIDE)),
  hips_rise_first: fix(over("torso_tilt", "rise", 10, { ...SIDE, during: "effort" })),
  overextends_top: fix(under("torso_lean", "min", -8, SIDE)),
  lifts_too_high: fix(under("torso_tilt", "min", 62, SIDE)),
  hips_lift: fix(over("hip_travel", "max", 0.1)),
  hips_move: fix(over("hip_travel", "max", 0.15)),
  leaves_pad: fix(over("torso_tilt", "range", 9, SIDE)),
  hip_bends: fix(under("hip", "min", 155, SIDE)),
  back_off_wall: fix(over("torso_tilt", "max", 10, SIDE)),
  // Pose landmarks have no points on the spine; the edge of the back shows its curve, from the side only.
  back_rounds: stop(over("back_middle", "max", 0.31, { views: ["side"] })),
  back_arches: fix(over("back_hollow", "max", 0.095, { views: ["side"] })),
  low_back_lifts: fix(null),
  pelvis_tucks: fix(over("hip_travel", "max", 0.1, SIDE)),

  // Arms and shoulders
  elbows_flare: fix(under("elbow_below_shoulder", "min", 0.18)),
  elbows_drop: fix(under("elbow_height", "min", -0.2)),
  elbow_bends: fix(over("elbow", "range", 28)),
  elbow_drifts: fix(over("upper_arm_tilt", "range", 20, SIDE)),
  arm_leaves_pad: fix(over("upper_arm_tilt", "range", 13, SIDE)),
  arms_bend: fix(under("elbow", "min", 150)),
  shrugs: fix(over("ear_to_shoulder", "fall", 0.09)),
  above_shoulder: fix(over("wrist_height", "max", 0.12)),
  hand_above_elbow: fix(over("wrist_over_elbow", "max", 0.1, FRONT)),
  shoulder_too_deep: fix(under("upper_arm_tilt", "min", 85, SIDE)),
  arms_too_far_back: fix(under("elbow_height", "min", -0.1, { views: ["head"] })),
  uneven_arms: tip(over("elbow_side_diff", "max", 22, FRONT)),
  support_arm_bends: fix(under("elbow", "min", 150, { ...FRONT, limb: "support" })),
  hands_too_far_up: fix(over("wrist_ahead_of_shoulder", "max", 0.25, SIDE)),
  hands_too_narrow: fix(under("wrist_spread", "min", 0.6, { views: ["front", "head"] })),
  shoulders_behind_hands: fix(over("wrist_ahead_of_shoulder", "max", 0.25, SIDE)),
  pulls_too_high: fix(over("arm_raise", "max", 78, SIDE)),
  bar_too_high: fix(over("arm_raise", "max", 78, SIDE)),
  bar_drifts: fix(over("wrist_ahead_of_knee", "rise", 0.2, SIDE)),
  behind_neck: stop(under("wrist_ahead_of_shoulder", "min", -0.09, SIDE)),
  arms_swing: fix(over("arm_raise", "range", 25)),
  arms_only: fix(under("shoulder_width", "range", 0.15, FRONT)),
  rotation_missing: tip(null),
  rolls_shoulders: tip(null),
  shoulders_forward: fix(null),
  // Straight wrists measured 154 degrees and more. From the front the hand points at the camera.
  wrist_bends: fix(under("wrist", "min", 130, { views: ["side"] })),
  forearm_tilts: fix(over("forearm_tilt", "max", 30)),
  forearm_lifts: fix(null),
  hands_touch_floor: tip(null),
  weights_clash: tip(null),
  weak_pinch: tip(null),

  // Head
  neck_off_line: fix(over("neck", "range", 22, SIDE)),
  pulls_neck: fix(null),

  // Legs and feet
  knees_cave: fix(under("knees_over_feet", "min", 0.76, FRONT)),
  knee_caves: fix(under("knee_line", "min", -0.08, FRONT)),
  knees_past_toes: tip(over("knee_ahead_of_toe", "max", 0.1, SIDE)),
  // A locked knee and a nearly straight one differ by less than the model's error.
  knee_locks: fix(null),
  knee_angle_changes: fix(over("knee", "range", 38, SIDE)),
  knees_bend: fix(under("knee", "min", 150)),
  support_leg_bends: fix(under("knee", "min", 152, { limb: "support" })),
  heels_lift: fix(over("heel_lift", "rise", 0.15, SIDE)),
  stiff_landing: stop(over("knee", "min", 145, { ...SIDE, during: "return" })),
  step_length_off: tip({ by: "signal", signal: "step_length", measure: "max", limit: { outside: [1, 2.6] }, ...SIDE }),
  stance_too_wide: tip(over("foot_spread", "max", 2.6, FRONT)),
  kicks_too_big: tip(over("leg_tilt", "range", 28, SIDE)),
  hips_far_from_bench: fix(over("hip_ahead_of_wrist", "max", 0.4, SIDE)),
  no_hip_curl: fix(over("hip", "min", 80, SIDE)),
  step_too_crossed: fix(null),
  feet_too_early: fix(null),
  lifts_with_back: stop(null),
  too_heavy: fix(null),
} as const satisfies Record<string, Issue>;
