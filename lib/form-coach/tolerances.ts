import type { IssueId } from "./types";

/**
 * How much of a flaw is still fine, for each exercise by itself. People are not machines: a set with small
 * flaws has to pass without a word. Every number lies between the biggest value seen in films of good sets and of
 * sets with small flaws, and the values seen in films with the real mistake. Null: the two overlap, so it is not judged.
 * For a rep that is too short it is the share of the way that may be missing.
 */
export const TOLERANCES: Record<string, Partial<Record<IssueId, number | null>>> = {
  "gym.barbell_curl": { elbow_drifts: 36 },
  "gym.barbell_squat": { knees_cave: 0.42, chest_drops: 0.27, partial_depth: 114 },
  "gym.bench_press": { elbows_flare: 106, forearm_tilts: 0.2, partial_depth: 0.71 },
  "gym.cable_crossover": { elbow_bends: 1.2 },
  "gym.cable_crunch": { hips_move: 0.28, arms_swing: 117 },
  "gym.cable_glute_kickback": { torso_swings: 18 },
  "gym.chest_press_machine": { leaves_pad: 0.16 },
  "gym.close_grip_bench_press": { elbows_flare: 63, partial_depth: 0.81 },
  "gym.deadlift": { back_rounds: 0.4 },
  "gym.dumbbell_fly": { elbow_bends: 43 },
  "gym.dumbbell_kickbacks": { elbow_drifts: 32, arms_not_straight: 155 },
  "gym.dumbbell_shoulder_press": { uneven_arms: 0.15 },
  "gym.hack_squat": { leaves_pad: 20 },
  "gym.hanging_leg_raise": { torso_swings: 16, no_hip_curl: -0.27 },
  "gym.hip_abduction_machine": { torso_swings: 0.12, partial_top: 18 },
  "gym.hip_thrust": { hips_not_open: -0.44 },
  "gym.hyperextension_weighted": { back_rounds: null },
  "gym.incline_bench_press": { partial_depth: 0.75 },
  "gym.lat_pulldown": { forearm_tilts: 67, partial_pull: 0.36 },
  "gym.lateral_raise": { above_shoulder: 0.15 },
  "gym.leg_press": { pelvis_tucks: 0.23, partial_depth: 0.44 },
  "gym.machine_preacher_curl": { arm_leaves_pad: 18 },
  "gym.overhead_press": { leans_back: -9.1, bar_drifts: 0.35, arms_not_straight: 125 },
  "gym.pec_deck_machine": { shrugs: 0.028 },
  "gym.plank_with_plate": { hips_high: 0.12 },
  "gym.pull_up": { torso_swings: 14, partial_pull: 0.31 },
  "gym.rear_delt_fly": { elbow_bends: 32 },
  "gym.romanian_deadlift": { back_rounds: null, knee_angle_changes: 0.68, bar_drifts: 0.15 },
  "gym.seated_cable_row": { back_rounds: 0.32, no_full_stretch: 0.2 },
  "gym.skull_crusher": { elbow_drifts: 43 },
  "gym.upright_row": { above_shoulder: 0.14 },
  "home.curtsy_lunges": { knee_caves: -0.27 },
  "home.diamond_pushups": { hands_too_far_up: 0.19 },
  "home.flutter_kicks": { kicks_too_big: 34 },
  "home.glute_bridges": { back_arches: 0.15 },
  "home.reverse_snow_angels": { elbow_bends: 51 },
  "home.superman": { lifts_too_high: 59 },
  "home.triceps_dips": { hips_far_from_bench: 0.61 },
  "home.wall_sit": { holds_too_high: 127, back_off_wall: 14 },
  "gym.bayesian_curl": { no_full_stretch: 0.21 },
  "gym.leg_curl": { partial_top: 0.39 },
  "gym.overhead_triceps_extension": { partial_depth: 0.4 },
  "gym.straight_arm_pulldown": { partial_pull: 0.31 },
  "home.hammer_curls": { no_full_stretch: 0.21 },
  "home.inverted_rows": { partial_pull: 0.36 },
  "home.jump_squats": { partial_depth: 0.2 },
  "home.wide_grip_pushups": { partial_depth: 0.43 },
};

/** Reported when it is plain to see, but a light case can pass unseen. The person is told to mind it as well. */
export const EASY_TO_MISS: Record<string, IssueId[]> = {
  "gym.bench_press": ["forearm_tilts"],
  "gym.bent_over_row": ["back_rounds"],
  "gym.chest_press_machine": ["wrist_bends"],
  "gym.close_grip_bench_press": ["partial_depth"],
  "gym.deadlift": ["back_rounds"],
  "gym.hack_squat": ["leaves_pad"],
  "gym.hip_abduction_machine": ["partial_top"],
  "gym.hip_thrust": ["hips_not_open"],
  "gym.lat_pulldown": ["partial_pull"],
  "gym.leg_press": ["pelvis_tucks"],
  "gym.pec_deck_machine": ["elbow_bends"],
};
