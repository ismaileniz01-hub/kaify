import { over, reach, under } from "./issues";
import type { Detection, IssueId, RepRule, SignalId } from "./types";

/**
 * What single exercises need instead of the rules of their pattern. Found by filming every exercise in the lab,
 * done well and with each of its mistakes (docs/form-coach.md). Null: the camera could not tell the mistake
 * from a good set, so it is told to the person as not checked instead of being guessed.
 */
type Measured = {
  /** Replaces parts of the rep rule of the pattern. */
  rep?: Partial<RepRule>;
  /** The joint whose angle is still shown when the rep is no longer counted by it. */
  angle?: SignalId;
  detect?: Partial<Record<IssueId, Detection | null>>;
};

/** How far the shoulders travel is steadier than any joint, and it looks the same from every side. */
const byShoulders = (turn: number): Partial<RepRule> => ({ signal: "shoulder_travel", start: 0, turn });
/** The line through the body moves less in the picture than a tape measure would say. */
const HIPS_SAG = under("hip_line", "min", -0.05);
/** From the side the far elbow is hidden and the near one covers the chest. */
const PUSH_UP = { hips_sag: HIPS_SAG, elbows_flare: null, neck_off_line: null } satisfies Measured["detect"];
/** Hands that stay close to the body mean bent elbows; the elbow itself points at the camera. */
const FLY_ELBOWS = under("wrist_to_hip", "max", 1.265);
const SHRUG: Measured = { rep: byShoulders(0.1), detect: { arms_bend: null } };

export const MEASURED: Record<string, Measured> = {
  // The shins lie on the floor, so the line of the body ends at the knees.
  "home.knee_pushups": {
    rep: byShoulders(0.62),
    angle: "elbow",
    detect: { hips_sag: under("bridge_line", "min", -0.09), hips_high: over("bridge_line", "max", 0.14) },
  },
  "home.push_ups": { rep: byShoulders(0.58), angle: "elbow", detect: PUSH_UP },
  "home.wide_grip_pushups": { rep: byShoulders(0.58), angle: "elbow", detect: PUSH_UP },
  "home.diamond_pushups": {
    rep: byShoulders(0.58),
    angle: "elbow",
    detect: { ...PUSH_UP, hands_too_far_up: over("wrist_ahead_of_shoulder", "max", 0.17) },
  },
  "home.decline_pushups": { rep: { signal: "hip_travel", start: 0, turn: 0.35 }, angle: "elbow", detect: PUSH_UP },
  "home.chair_pushups": { rep: byShoulders(0.5), angle: "elbow", detect: PUSH_UP },
  "home.archer_pushups": { rep: { signal: "shoulder_travel", start: 0.05, turn: 2.2 }, angle: "elbow", detect: { support_arm_bends: null, torso_turns: null } },
  "home.pike_pushups": {
    rep: byShoulders(0.2),
    detect: { hips_drop: under("leg_tilt", "min", 137), elbows_flare: null, shoulders_behind_hands: null },
  },
  "home.dolphin_pushups": {
    rep: byShoulders(0.37),
    detect: { hips_drop: over("hip_travel", "max", 0.5), back_rounds: null },
  },
  "home.doorway_rows": { rep: byShoulders(0.74), angle: "elbow", detect: { body_breaks: null } },
  "home.inverted_rows": { rep: byShoulders(0.6), detect: { pulls_too_high: null } },
  "home.curtsy_lunges": { rep: byShoulders(0.49) },
  "home.side_lunges": { rep: byShoulders(0.72), detect: { support_leg_bends: null } },
  "home.glute_bridges": {
    rep: { signal: "hip_travel", start: 0, turn: 0.56 },
    detect: {
      back_arches: over("bridge_line", "max", 0.14),
      hips_not_open: under("leg_tilt", "range", 28.5),
    },
  },
  "home.triceps_dips": {
    rep: byShoulders(0.35),
    detect: { shoulder_too_deep: null, hips_far_from_bench: over("hip_ahead_of_wrist", "max", 0.55) },
  },
  "home.mountain_climbers": {
    rep: { signal: "step_length", start: 0.12, turn: 1.45 },
    detect: { shoulders_behind_hands: over("wrist_ahead_of_shoulder", "max", 0.2), knee_drive_short: null },
  },
  "home.wall_sit": { detect: { knees_past_toes: over("knee_ahead_of_toe", "max", -0.15) } },
  "home.superman": { rep: { signal: "wrist_height", start: 0.04, turn: 0.32 }, detect: { no_pause: null, neck_off_line: null } },
  "home.floor_press": { rep: { signal: "wrist_height", start: 0.84, turn: 0.43 }, angle: "elbow", detect: { elbows_flare: null } },

  "gym.dumbbell_fly": { rep: { signal: "wrist_height", start: 2.7, turn: 0.6 }, detect: { arms_too_far_back: null } },
  "gym.incline_dumbbell_bench_press": { detect: { partial_depth: null } },
  // Dumbbells hide neither the arms nor the chest, so it is filmed from the side, where the model sees a lying person best.
  "gym.dumbbell_bench_press": {
    rep: { signal: "wrist_height", start: 0.89, turn: 0.28 },
    detect: {
      elbows_flare: under("elbow_below_shoulder", "range", 0.11),
      // Hands that travel along the body towards the hips leave the elbows behind.
      forearm_tilts: over("wrist_ahead_of_hip", "range", 0.47),
      partial_depth: null,
    },
  },
  "gym.arnold_press": {
    rep: { signal: "wrist_height", start: 0.1, turn: 0.76 },
    angle: "elbow",
    detect: { arms_not_straight: null, uneven_arms: over("elbow_height_diff", "max", 0.25, { at: "turn" }) },
  },
  "gym.bayesian_curl": { detect: { elbow_drifts: over("arm_swing", "range", 26) } },
  "gym.preacher_curl": { rep: { signal: "wrist_over_elbow", start: -0.22, turn: 0.45 }, angle: "elbow", detect: { arm_leaves_pad: over("elbow_height", "max", -0.22) } },
  "gym.decline_bench_press": { rep: { signal: "wrist_height", start: 1.3, turn: 0.39 }, angle: "elbow", detect: { bar_too_high: null } },
  "gym.cable_chest_fly": { detect: { elbow_bends: FLY_ELBOWS, torso_swings: over("torso_tilt", "range", 7) } },
  "gym.cable_crossover": { detect: { elbow_bends: FLY_ELBOWS } },

  "gym.pull_up": {
    rep: byShoulders(0.62),
    detect: { torso_swings: over("torso_tilt", "range", 10), partial_pull: reach("turn"), no_full_stretch: null },
  },
  "gym.assisted_pull_up": {
    rep: byShoulders(0.62),
    detect: { torso_swings: over("torso_tilt", "range", 16), partial_pull: reach("turn"), no_full_stretch: null },
  },
  "gym.wide_grip_row": { rep: { signal: "wrist_ahead_of_hip", start: 1.19, turn: 0.8 } },
  "gym.single_arm_dumbbell_row": { detect: { pulls_too_high: null, no_full_stretch: null } },

  "gym.upright_row": { rep: { signal: "arm_raise", start: 11, turn: 72 }, angle: "elbow", detect: { torso_swings: null } },
  "gym.dumbbell_kickbacks": { rep: { signal: "hand_towards_hip", start: 0.17, turn: 0.5 }, angle: "elbow", detect: { arms_not_straight: under("elbow", "max", 158) } },
  "gym.skull_crusher": { detect: { elbows_flare: null, elbow_drifts: over("upper_arm_tilt", "range", 28) } },
  "gym.hyperextension_weighted": { rep: { signal: "torso_tilt", start: 44, turn: 122 }, angle: "hip", detect: { overextends_top: null } },
  "gym.reverse_curl": { detect: { wrist_bends: null } },
  "gym.overhead_triceps_extension": { detect: { elbows_flare: null } },

  "gym.bulgarian_split_squat": {
    rep: byShoulders(0.55),
    angle: "knee",
    detect: { chest_drops: over("torso_tilt", "max", 23), heels_lift: null },
  },
  "gym.step_up": { detect: { hips_not_open: over("torso_tilt", "min", 20, { at: "turn" }) } },
  "gym.sumo_deadlift": {
    rep: { signal: "hip_travel", start: 0, turn: 0.8 },
    angle: "hip",
    detect: { knees_cave: under("knees_over_feet", "min", 0.58) },
  },
  "gym.rack_pull": { rep: byShoulders(0.6), detect: { back_rounds: null } },

  "gym.cable_crunch": { rep: { signal: "shoulder_travel", start: 0, turn: 1.14 }, 
    detect: { arms_swing: over("upper_arm_tilt", "range", 86) },
  },
  "gym.weighted_crunch": { detect: { arms_swing: over("wrist_ahead_of_shoulder", "range", 0.48) } },
  "gym.decline_sit_up": {
    rep: { signal: "torso_tilt", start: 104, turn: 24 },
    detect: { arms_swing: over("upper_arm_tilt", "range", 43) },
  },
  "gym.hanging_leg_raise": { detect: { no_hip_curl: over("hip_line", "max", -0.3, { at: "turn" }) } },
  "gym.dragon_sit_up": { rep: { signal: "hip_travel", start: 0, turn: 0.73 }, detect: { hip_bends: null } },
  "gym.russian_twist_weighted": {
    rep: { signal: "wrist_ahead_of_knee", start: 0.73, turn: -0.48 },
    detect: { arms_only: null },
  },
  "gym.plank_with_plate": { detect: { hips_sag: under("hip_line", "min", -0.045), neck_off_line: null } },

  "gym.barbell_shrug": SHRUG,
  "gym.dumbbell_shrug": SHRUG,
  "gym.trap_bar_shrug": SHRUG,
  "gym.cable_shrug": { rep: byShoulders(0.1), detect: { arms_bend: under("elbow", "min", 147), no_pause: null } },

  "gym.deadlift": { rep: { signal: "hip_travel", start: 0, turn: 0.8 }, angle: "hip" },
  "gym.romanian_deadlift": { rep: { signal: "hip_travel", start: 0, turn: 0.57 }, angle: "hip" },
  // No plates in front of the body: the curve of the back shows by how much it changes within a rep.
  "gym.dumbbell_romanian_deadlift": {
    rep: { signal: "hip_travel", start: 0, turn: 0.54 },
    angle: "hip",
    detect: { back_rounds: over("back_middle", "range", 0.155, { views: ["side"] }) },
  },
  "gym.standing_calf_raise": { rep: { signal: "hip_travel", start: 0, turn: 0.25 } },
  "gym.bench_press": { rep: { signal: "elbow_height", start: 0.55, turn: -0.1 }, angle: "elbow" },
  "gym.barbell_curl": { rep: { signal: "wrist_height", start: -0.96, turn: -0.3 }, angle: "elbow" },
  "gym.machine_preacher_curl": { rep: { signal: "wrist_height", start: -0.6, turn: 0.157 }, angle: "elbow" },
  "gym.close_grip_bench_press": { rep: { signal: "elbow_height", start: 0.55, turn: -0.08 }, angle: "elbow" },
  "gym.leg_press": { rep: { signal: "shoulder_to_knee", start: 1.25, turn: 0.87 }, angle: "knee" },
};
