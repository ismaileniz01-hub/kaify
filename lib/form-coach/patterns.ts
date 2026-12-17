import { over, reach, under } from "./issues";
import type { BreathId, Detection, IssueId, PatternMode, RepRule, SignalId, TempoId } from "./types";

export type Pattern = {
  mode: PatternMode;
  breath: BreathId;
  tempo: TempoId;
  rep?: RepRule;
  /** The pose counts as held while the signal stays inside this window. */
  hold?: { signal: SignalId; min: number; max: number };
  /** The joint whose angle is shown, when the rep is not counted by that angle itself. */
  angle?: SignalId;
  /**
   * The person lies on a bench. The pose model was trained on upright people and loses lying ones,
   * so the picture is turned until the head is at the top.
   */
  lying?: true;
  /** Replaces the default detection from issues.ts where this movement needs it. */
  detect?: Partial<Record<IssueId, Detection | null>>;
};

/**
 * `angle` is the joint shown as a number when the rep is counted by something else. It is left out where the
 * number was more than 20 degrees off in our tests: on a bench, bent over, and with hands in front of the face.
 */
type More = { tempo?: TempoId; angle?: SignalId; detect?: Pattern["detect"]; lying?: true; relative?: true; alternating?: true };

const reps = (
  breath: BreathId,
  signal: SignalId,
  start: number,
  turn: number,
  effort: RepRule["effort"],
  { tempo = "controlled", detect, lying, angle, ...flags }: More = {},
): Pattern => ({ mode: "reps", breath, tempo, lying, angle, rep: { signal, start, turn, effort, ...flags }, detect });

const SIDE_ONLY = { views: ["side"] } as const;
const FACING = { views: ["front", "back"] } as const;
/**
 * The height of both elbows in the picture, steadier than comparing two angles in space. Judged at the top only:
 * low elbows seen a little from the side differ by 0.24 in a trainer's correct set.
 */
const UNEVEN_RAISE = over("elbow_height_diff", "max", 0.15, { ...FACING, at: "turn" });

/** A press on a bench. The bar is judged in its lowest place. */
const BENCH_PRESS = {
  elbows_flare: over("arm_raise", "min", 98, { at: "turn" }),
  bar_too_high: over("arm_raise", "min", 98, { at: "turn" }),
  // The bar comes down too close to the hips: the hands are no longer above the elbows.
  forearm_tilts: over("hand_towards_hip", "min", 0.12, { at: "turn" }),
  // The far hand is hidden behind the chest too often to compare both.
  uneven_arms: null,
  partial_depth: over("wrist_height", "min", 0.59, { at: "turn" }),
} satisfies Pattern["detect"];

/**
 * Movement patterns. An exercise points to one pattern and inherits its rep
 * rule, breathing, tempo and detections. Angles are degrees, the rest ratios.
 */
export const PATTERNS = {
  // Push
  push_up: reps("push", "elbow", 160, 95, "toStart"),
  pike_push_up: reps("push", "elbow", 155, 90, "toStart"),
  dolphin: reps("push", "arm_raise", 165, 110, "toStart", { tempo: "slow", detect: { hips_drop: over("hip", "max", 140) } }),
  // A narrow grip keeps the upper arms close to the body.
  close_press: reps("push", "wrist_height", 1.13, 0.34, "toStart", {
    lying: true,
    detect: {
      elbows_flare: over("arm_raise", "min", 60, { at: "turn" }),
      uneven_arms: null,
      partial_depth: over("wrist_height", "min", 0.58, { at: "turn" }),
    },
  }),
  // The bar is followed instead of the elbow, which the plates and the chest hide.
  lying_press: reps("push", "wrist_height", 1.08, 0.36, "toStart", { lying: true, detect: BENCH_PRESS }),
  // On a tilted bench straight forearms lean along the body, by an amount that depends on the bench.
  tilted_press: reps("push", "wrist_height", 1.08, 0.36, "toStart", { lying: true, detect: { ...BENCH_PRESS, forearm_tilts: null } }),
  floor_press: reps("push", "elbow", 160, 95, "toStart", { lying: true }),
  // The seat holds the hips, so the hands are followed from there: a flared elbow or a moving back changes nothing.
  machine_press: reps("push", "wrist_ahead_of_hip", 0.35, 0.85, "toTurn", {
    angle: "elbow",
    detect: {
      elbows_flare: under("elbow_below_shoulder", "min", 0.4, { at: "start" }),
      leaves_pad: over("shoulder_travel", "max", 0.14, { ...SIDE_ONLY, shows: "torso_tilt" }),
      wrist_bends: under("wrist", "min", 148, SIDE_ONLY),
      // The model does not move the shoulder point far enough to tell.
      shrugs: null,
    },
  }),
  overhead_press: reps("push", "arm_raise", 25, 160, "toTurn", {
    angle: "elbow",
    detect: {
      bar_drifts: over("wrist_ahead_of_shoulder", "max", 0.33, { at: "turn" }),
      leans_back: under("torso_lean", "min", -5, { ...SIDE_ONLY, at: "turn" }),
      arms_not_straight: under("arm_raise", "max", 138),
      wrist_bends: null,
    },
  }),
  shoulder_press: reps("push", "elbow_height", -0.2, 0.44, "toTurn", {
    detect: {
      forearm_tilts: over("forearm_tilt", "max", 31, { at: "start" }),
      uneven_arms: UNEVEN_RAISE,
    },
  }),
  bench_dip: reps("push", "elbow", 160, 95, "toStart"),
  fly_lying: reps("effort", "wrist_spread", 0.6, 2.2, "toStart", { lying: true }),
  fly_standing: reps("effort", "wrist_spread", 3.6, 0.8, "toTurn"),
  // The pads stop wider apart than free hands.
  pec_deck: reps("effort", "wrist_spread", 4.2, 1.8, "toTurn", {
    detect: {
      elbows_drop: under("elbow_height", "min", -0.165, { at: "start" }),
      elbow_bends: under("hands_past_elbows", "max", 1.55, { at: "start" }),
      shrugs: under("elbow_below_shoulder", "min", 0.065, { at: "turn" }),
      // From the front the arms only point away from the camera.
      arms_too_far_back: null,
    },
  }),

  // Pull
  vertical_pull: reps("pull", "elbow_below_shoulder", -0.3, 0.38, "toTurn", {
    angle: "elbow",
    detect: {
      partial_pull: over("wrist_height", "min", 0.22, { at: "turn" }),
      shrugs: null,
      // A trainer's correct pulldown leans back by up to 20 degrees.
      torso_swings: over("torso_tilt", "range", 23),
      // Trainer recordings: forearms under the bar 20-28 degrees, elbows behind it 57.
      forearm_tilts: over("forearm_tilt", "max", 54, { at: "turn", views: ["side"] }),
    },
  }),
  row: reps("pull", "elbow", 155, 85, "toTurn", { detect: { torso_swings: over("torso_tilt", "range", 18) } }),
  seated_row: reps("pull", "wrist_to_hip", 1.28, 0.73, "toTurn", {
    angle: "elbow",
    detect: {
      torso_swings: over("torso_tilt", "range", 18),
      elbows_flare: under("elbow_below_shoulder", "max", 0.42, { at: "turn" }),
      back_rounds: over("back_middle", "max", 0.3, { ...SIDE_ONLY, at: "start" }),
      shrugs: null,
    },
  }),
  // Plates hide the hands, the upper arm stays visible. A full pull takes the elbow behind the back.
  bent_row: reps("pull", "arm_swing", 55, -15, "toTurn", {
    detect: {
      torso_swings: over("torso_tilt", "range", 18),
      // A trainer's correct chest-supported rows moved by more than 9 degrees.
      leaves_pad: over("torso_tilt", "range", 15.5, SIDE_ONLY),
      // At the top the elbows hide the back, so it is judged while the arms hang.
      back_rounds: over("back_middle", "max", 0.3, { ...SIDE_ONLY, at: "start" }),
      shrugs: null,
    },
  }),
  straight_arm_pull: reps("pull", "arm_raise", 140, 30, "toTurn"),
  face_pull: reps("pull", "wrist_ahead_of_hip", 0.9, 0.22, "toTurn", {
    detect: { leans_back: over("torso_tilt", "range", 7.6, SIDE_ONLY) },
  }),

  // Shoulders, arms and traps
  raise: reps("effort", "arm_raise", 15, 85, "toTurn", {
    detect: {
      above_shoulder: over("elbow_height", "max", 0.08),
      // Shoulders rise on their own when the arms go up, by as much as a real shrug adds.
      shrugs: null,
      // From the front only a sideways swing shows.
      torso_swings: over("shoulder_level", "range", 0.075, FACING),
      uneven_arms: UNEVEN_RAISE,
    },
  }),
  rear_raise: reps("effort", "wrist_spread", 0.8, 2.4, "toTurn"),
  upright_row: reps("effort", "elbow", 165, 80, "toTurn", {
    detect: {
      above_shoulder: over("elbow_height", "max", 0.08),
      shrugs: null,
      uneven_arms: UNEVEN_RAISE,
    },
  }),
  // Swinging the weight up moves the shoulders, even when the back stays straight.
  curl: reps("effort", "elbow", 165, 60, "toTurn", { detect: { elbow_drifts: over("upper_arm_tilt", "range", 30, SIDE_ONLY), torso_swings: over("shoulder_travel", "max", 0.22, { shows: "torso_tilt" }) } }),
  // The model draws a bent wrist almost straight here.
  pushdown: reps("push", "elbow", 80, 168, "toTurn", { detect: { wrist_bends: null } }),
  extension: reps("effort", "elbow", 160, 90, "toStart"),
  kickback_arm: reps("effort", "elbow", 95, 165, "toTurn"),
  shrug: reps("effort", "ear_to_shoulder", 0, -0.08, "toTurn", { relative: true }),
  wrist: { mode: "timer", breath: "effort", tempo: "controlled" },

  // Legs and hips
  squat: reps("brace", "knee", 170, 90, "toStart", {
    detect: {
      partial_depth: over("knee", "min", 108, { at: "turn" }),
      // Seen at an angle, a torso that tips forward brings the head down to the shoulders.
      chest_drops: over("ear_to_shoulder", "range", 0.22, { views: ["diagonal"], shows: "torso_tilt" }),
    },
  }),
  hack_squat: reps("push", "shoulder_travel", 0, 0.44, "toStart", {
    angle: "knee",
    detect: { leaves_pad: over("torso_tilt", "range", 14, SIDE_ONLY) },
  }),
  jump_squat: reps("brace", "knee", 165, 105, "toStart", { tempo: "jump" }),
  leg_press: reps("push", "knee", 170, 102, "toStart", {
    detect: { pelvis_tucks: over("hip_travel", "max", 0.16, SIDE_ONLY) },
  }),
  lunge: reps("brace", "knee", 165, 95, "toStart", { detect: { chest_drops: over("torso_tilt", "max", 35) } }),
  // The whole body rises by the height of the box, so the hips are followed instead of the knee the box hides.
  step_up: reps("push", "hip_travel", 0, 0.85, "toTurn", { angle: "knee", detect: { chest_drops: over("torso_tilt", "max", 36) } }),
  side_lunge: reps("brace", "knee", 165, 110, "toStart"),
  leg_extension: reps("effort", "knee", 95, 165, "toTurn"),
  leg_curl: reps("effort", "knee", 165, 78, "toTurn", { detect: { hips_lift: over("hip_travel", "max", 0.15) } }),
  hip_hinge: reps("brace", "hip", 170, 80, "toStart", {
    detect: {
      hips_not_open: reach("start"),
      back_rounds: over("back_middle", "max", 0.33, { ...SIDE_ONLY, at: "turn" }),
      bar_drifts: over("wrist_ahead_of_shoulder", "max", 0.06, { ...SIDE_ONLY, at: "turn" }),
      // Plates hide the knees. Sitting down instead of bending over brings the hips close to the hands.
      knee_angle_changes: under("wrist_to_hip", "max", 0.75, { ...SIDE_ONLY, at: "turn", shows: "knee" }),
    },
  }),
  floor_pull: reps("brace", "hip", 55, 170, "toTurn", {
    detect: {
      back_rounds: over("back_middle", "max", 0.3, { ...SIDE_ONLY, at: "start" }),
      // Found in 2 of 10 filmed examples only.
      hips_rise_first: null,
      overextends_top: null,
    },
  }),
  rack_pull: reps("brace", "hip", 115, 170, "toTurn"),
  bridge: reps("effort", "hip", 125, 172, "toTurn", { detect: { back_arches: over("bridge_line", "max", 0.07) } }),
  hip_thrust: reps("effort", "torso_tilt", 30, 78, "toTurn", {
    detect: {
      back_arches: null,
      hips_not_open: under("bridge_line", "max", -0.31, { at: "turn" }),
    },
  }),
  kickback_leg: reps("effort", "leg_tilt", 172, 150, "toTurn"),
  abduction: reps("effort", "knee_spread", 1.4, 3.6, "toTurn", {
    detect: { partial_top: under("leg_tilt", "range", 21), torso_swings: over("shoulder_level", "range", 0.08, FACING) },
  }),
  calf: reps("effort", "heel_lift", -0.14, 0.12, "toTurn", {
    detect: {
      knees_bend: over("knee", "range", 18, SIDE_ONLY),
      // A foot is too small in the picture to tell a short raise from a full one.
      partial_top: null,
      heel_not_low: null,
      drops_fast: null,
    },
  }),
  back_extension: reps("effort", "hip", 170, 105, "toStart", {
    detect: { overextends_top: under("hip_line", "min", -0.06), hips_not_open: reach("start") },
  }),
  wall_sit: { mode: "hold", breath: "steady", tempo: "hold", hold: { signal: "knee", min: 80, max: 135 } },

  // Core
  plank: { mode: "hold", breath: "steady", tempo: "hold", hold: { signal: "hip_line", min: -0.08, max: 0.1 } },
  plank_jack: { mode: "steady", breath: "steady", tempo: "rhythm" },
  climber: reps("steady", "hip", 160, 80, "toTurn", {
    tempo: "rhythm",
    alternating: true,
    detect: { hips_high: over("hip_travel", "max", 0.2) },
  }),
  crunch: reps("effort", "torso_tilt", 88, 65, "toTurn"),
  cable_crunch: reps("effort", "shoulder_to_knee", 1.4, 0.8, "toTurn"),
  bicycle: reps("steady", "hip", 160, 75, "toTurn", { tempo: "slow", alternating: true }),
  sit_up: reps("effort", "hip", 130, 70, "toTurn"),
  leg_raise: reps("effort", "hip", 165, 95, "toTurn"),
  hanging_leg_raise: reps("effort", "hip", 170, 85, "toTurn"),
  flutter: { mode: "steady", breath: "steady", tempo: "rhythm" },
  dragon_flag: reps("steady", "leg_tilt", 25, 75, "toStart", { tempo: "slow" }),
  twist: reps("steady", "shoulder_width", 0, -0.25, "toTurn", { tempo: "slow", relative: true, alternating: true }),
  prone_lift: reps("effort", "shoulder_travel", 0, 0.12, "toTurn", { tempo: "slow", relative: true }),
  prone_sweep: reps("steady", "wrist_to_hip", 2, 0.5, "toTurn", { tempo: "slow" }),
  wall_walk: { mode: "steady", breath: "steady", tempo: "climb" },

  // Grip
  carry: { mode: "timer", breath: "steady", tempo: "walk" },
  pinch: { mode: "timer", breath: "steady", tempo: "hold" },
} satisfies Record<string, Pattern>;
