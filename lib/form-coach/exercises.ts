import type { BreathId, CameraView, IssueId, MuscleId, PatternId, TrackingLevel } from "./types";

export type ExerciseSpec = {
  pattern: PatternId;
  level: TrackingLevel;
  view: CameraView;
  muscles: { main: MuscleId[]; helpers: MuscleId[] };
  /** The mistakes to watch, most important first. */
  issues: IssueId[];
  /** Overrides the breathing of the pattern. */
  breath?: BreathId;
  /** Shares the written guide of another exercise that is the same movement. */
  textOf?: string;
};

const ex = (
  pattern: PatternId,
  level: TrackingLevel,
  view: CameraView,
  main: MuscleId[],
  helpers: MuscleId[],
  issues: IssueId[],
  options: Pick<ExerciseSpec, "breath" | "textOf"> = {},
): ExerciseSpec => ({ pattern, level, view, muscles: { main, helpers }, issues, ...options });

/** Keys match lib/exercise-library.ts without the "library.ex." prefix. */
export const EXERCISES: Record<string, ExerciseSpec> = {
  // Home
  "home.knee_pushups": ex("push_up", "full", "side", ["chest"], ["front_delts", "triceps", "abs"], ["hips_sag", "hips_high", "partial_depth"]),
  "home.push_ups": ex("push_up", "full", "side", ["chest"], ["front_delts", "triceps", "abs"], ["hips_sag", "partial_depth", "hips_high", "elbows_flare"]),
  "home.wide_grip_pushups": ex("push_up", "full", "side", ["chest"], ["front_delts", "triceps", "abs"], ["hips_sag", "partial_depth", "hips_high"]),
  "home.diamond_pushups": ex("push_up", "full", "side", ["triceps"], ["chest", "front_delts", "abs"], ["hips_sag", "hands_too_far_up", "elbows_flare"]),
  "home.decline_pushups": ex("push_up", "full", "side", ["upper_chest", "front_delts"], ["triceps", "abs"], ["hips_sag", "partial_depth", "neck_off_line"]),
  "home.archer_pushups": ex("push_up", "partial", "front", ["chest"], ["triceps", "front_delts", "abs"], ["support_arm_bends", "torso_turns", "drops_fast"]),
  "home.floor_press": ex("floor_press", "partial", "side", ["chest", "triceps"], ["front_delts"], ["elbows_flare", "leaves_pad", "weights_clash"]),
  "home.pike_pushups": ex("pike_push_up", "full", "side", ["shoulders"], ["triceps", "upper_chest", "abs"], ["hips_drop", "elbows_flare", "shoulders_behind_hands"]),
  "home.wall_walk": ex("wall_walk", "timer", "side", ["shoulders", "abs"], ["triceps", "upper_back", "glutes"], ["hips_sag", "feet_too_early", "rushes"]),
  "home.dolphin_pushups": ex("dolphin", "full", "side", ["shoulders", "abs"], ["upper_back", "hamstrings"], ["hips_drop", "back_rounds", "partial_depth"]),
  "home.side_lateral_raise": ex("raise", "full", "front", ["side_delts"], ["traps", "stabilizers"], ["torso_swings", "above_shoulder", "shrugs", "hand_above_elbow", "uneven_arms"]),
  "home.front_raise": ex("raise", "full", "side", ["front_delts"], ["upper_chest", "traps"], ["leans_back", "above_shoulder", "drops_fast"]),
  "home.superman": ex("prone_lift", "partial", "side", ["lower_back", "glutes"], ["hamstrings", "upper_back"], ["lifts_too_high", "neck_off_line", "no_pause"]),
  "home.reverse_snow_angels": ex("prone_sweep", "partial", "above", ["upper_back", "rear_delts"], ["traps", "stabilizers"], ["elbow_bends", "hands_touch_floor", "rushes"]),
  "home.doorway_rows": ex("row", "partial", "side", ["mid_back"], ["lats", "biceps", "grip"], ["body_breaks", "partial_pull", "drops_fast"]),
  "home.inverted_rows": ex("row", "full", "side", ["mid_back", "lats"], ["biceps", "rear_delts", "abs"], ["hips_sag", "pulls_too_high", "partial_pull"]),
  "home.swimmers": ex("prone_sweep", "partial", "above", ["upper_back", "shoulders"], ["lower_back", "glutes"], ["back_arches", "neck_off_line", "rushes"]),
  "home.bodyweight_squat": ex("squat", "full", "diagonal", ["quads", "glutes"], ["inner_thighs", "hamstrings", "abs"], ["knees_cave", "chest_drops", "heels_lift", "partial_depth"]),
  "home.wall_sit": ex("wall_sit", "full", "side", ["quads"], ["glutes", "abs"], ["knees_past_toes", "holds_too_high", "back_off_wall"]),
  "home.jump_squats": ex("jump_squat", "full", "side", ["quads", "glutes"], ["calves", "hamstrings", "abs"], ["stiff_landing", "knees_cave", "partial_depth"]),
  "home.curtsy_lunges": ex("side_lunge", "partial", "front", ["glutes"], ["quads", "inner_thighs", "side_glutes"], ["knee_caves", "leans_sideways", "step_too_crossed"]),
  "home.side_lunges": ex("side_lunge", "full", "front", ["glutes", "quads"], ["inner_thighs", "hamstrings"], ["knee_caves", "partial_depth", "support_leg_bends"]),
  "home.glute_bridges": ex("bridge", "full", "side", ["glutes"], ["hamstrings", "abs"], ["back_arches", "hips_not_open", "drops_fast"]),
  "home.triceps_dips": ex("bench_dip", "partial", "side", ["triceps"], ["chest", "front_delts"], ["shoulder_too_deep", "shrugs", "hips_far_from_bench"]),
  "home.chair_pushups": ex("push_up", "full", "side", ["chest", "triceps"], ["front_delts", "abs"], ["hips_sag", "partial_depth", "elbows_flare"]),
  "home.bicep_curls": ex("curl", "full", "side", ["biceps"], ["forearms"], ["torso_swings", "elbow_drifts", "no_full_stretch"]),
  "home.hammer_curls": ex("curl", "full", "side", ["biceps"], ["forearms"], ["elbow_drifts", "torso_swings", "no_full_stretch"]),
  "home.bicycle_crunches": ex("bicycle", "partial", "side", ["obliques", "abs"], ["hip_flexors"], ["pulls_neck", "rushes", "low_back_lifts"]),
  "home.leg_raises": ex("leg_raise", "full", "side", ["abs"], ["hip_flexors"], ["low_back_lifts", "drops_fast", "rushes"]),
  "home.flutter_kicks": ex("flutter", "partial", "side", ["abs"], ["hip_flexors", "quads"], ["low_back_lifts", "knees_bend", "kicks_too_big"]),
  "home.mountain_climbers": ex("climber", "full", "side", ["abs", "shoulders"], ["hip_flexors", "quads", "heart_lungs"], ["hips_high", "shoulders_behind_hands", "knee_drive_short"]),
  "home.plank_jacks": ex("plank_jack", "full", "side", ["abs", "shoulders"], ["side_glutes", "heart_lungs"], ["hips_sag", "hips_high", "shrugs"]),

  // Gym: chest
  "gym.bench_press": ex("lying_press", "partial", "diagonal", ["chest"], ["triceps", "front_delts"], ["elbows_flare", "forearm_tilts", "uneven_arms", "partial_depth", "bounces"], { breath: "brace" }),
  "gym.dumbbell_bench_press": ex("lying_press", "partial", "side", ["chest"], ["triceps", "front_delts"], ["elbows_flare", "forearm_tilts", "uneven_arms", "partial_depth"]),
  "gym.incline_bench_press": ex("tilted_press", "partial", "diagonal", ["upper_chest"], ["front_delts", "triceps"], ["elbows_flare", "forearm_tilts", "uneven_arms", "partial_depth", "hips_lift"], { breath: "brace" }),
  "gym.incline_dumbbell_bench_press": ex("tilted_press", "partial", "diagonal", ["upper_chest"], ["front_delts", "triceps"], ["elbows_flare", "forearm_tilts", "uneven_arms", "partial_depth"]),
  "gym.decline_bench_press": ex("tilted_press", "partial", "diagonal", ["lower_chest"], ["triceps", "front_delts"], ["bar_too_high", "forearm_tilts", "uneven_arms", "partial_depth"], { breath: "brace" }),
  "gym.dumbbell_fly": ex("fly_lying", "partial", "head", ["chest"], ["front_delts"], ["arms_too_far_back", "elbow_bends", "drops_fast"]),
  "gym.cable_chest_fly": ex("fly_standing", "partial", "front", ["chest"], ["front_delts"], ["elbow_bends", "torso_swings", "drops_fast"]),
  "gym.cable_crossover": ex("fly_standing", "partial", "front", ["chest"], ["front_delts"], ["arms_too_far_back", "shoulders_forward", "elbow_bends"]),
  "gym.chest_press_machine": ex("machine_press", "partial", "side", ["chest"], ["triceps", "front_delts"], ["elbows_flare", "leaves_pad", "shrugs", "wrist_bends", "arms_not_straight"]),
  "gym.pec_deck_machine": ex("pec_deck", "partial", "front", ["chest"], ["front_delts"], ["elbows_drop", "arms_too_far_back", "elbow_bends", "shrugs", "drops_fast"]),

  // Gym: back
  "gym.deadlift": ex("floor_pull", "partial", "side", ["glutes", "lower_back", "hamstrings"], ["quads", "upper_back", "grip"], ["back_rounds", "hips_rise_first", "overextends_top"]),
  "gym.pull_up": ex("vertical_pull", "full", "side", ["lats"], ["biceps", "mid_back", "abs"], ["torso_swings", "no_full_stretch", "partial_pull"]),
  "gym.assisted_pull_up": ex("vertical_pull", "partial", "side", ["lats"], ["biceps", "mid_back"], ["torso_swings", "no_full_stretch", "partial_pull"]),
  "gym.lat_pulldown": ex("vertical_pull", "partial", "side", ["lats"], ["biceps", "mid_back", "rear_delts"], ["behind_neck", "torso_swings", "forearm_tilts", "shrugs", "no_full_stretch", "partial_pull"]),
  "gym.bent_over_row": ex("bent_row", "partial", "side", ["mid_back", "lats"], ["rear_delts", "biceps", "lower_back"], ["back_rounds", "torso_rises", "partial_pull"]),
  "gym.wide_grip_row": ex("seated_row", "partial", "side", ["upper_back", "rear_delts"], ["lats", "biceps"], ["torso_swings", "partial_pull", "drops_fast"]),
  "gym.seated_cable_row": ex("seated_row", "partial", "side", ["mid_back", "lats"], ["biceps", "rear_delts"], ["back_rounds", "torso_swings", "elbows_flare", "shrugs", "no_full_stretch"]),
  "gym.t_bar_row": ex("bent_row", "partial", "side", ["mid_back", "lats"], ["rear_delts", "biceps"], ["leaves_pad", "shrugs", "partial_pull", "rushes"]),
  "gym.single_arm_dumbbell_row": ex("bent_row", "partial", "side", ["lats", "mid_back"], ["rear_delts", "biceps", "abs"], ["torso_turns", "pulls_too_high", "no_full_stretch"]),
  "gym.straight_arm_pulldown": ex("straight_arm_pull", "full", "side", ["lats"], ["triceps", "abs"], ["elbow_bends", "torso_rises", "partial_pull"]),

  // Gym: shoulders
  "gym.overhead_press": ex("overhead_press", "full", "side", ["shoulders"], ["triceps", "upper_chest", "abs"], ["back_arches", "leans_back", "bar_drifts", "wrist_bends", "arms_not_straight"], { breath: "brace" }),
  "gym.dumbbell_shoulder_press": ex("shoulder_press", "full", "front", ["shoulders"], ["triceps", "upper_chest"], ["forearm_tilts", "uneven_arms", "back_arches", "no_full_stretch"]),
  "gym.lateral_raise": ex("raise", "full", "front", ["side_delts"], ["traps", "stabilizers"], ["torso_swings", "above_shoulder", "shrugs", "hand_above_elbow", "uneven_arms"], { textOf: "home.side_lateral_raise" }),
  "gym.front_raise": ex("raise", "full", "side", ["front_delts"], ["upper_chest", "traps"], ["leans_back", "above_shoulder", "drops_fast"], { textOf: "home.front_raise" }),
  "gym.rear_delt_fly": ex("rear_raise", "partial", "front", ["rear_delts"], ["mid_back", "traps"], ["elbow_bends", "torso_rises", "rushes"]),
  "gym.arnold_press": ex("shoulder_press", "partial", "front", ["front_delts", "side_delts"], ["triceps", "upper_chest"], ["back_arches", "rotation_missing", "arms_not_straight", "uneven_arms"]),
  "gym.face_pull": ex("face_pull", "full", "side", ["rear_delts", "mid_back"], ["rotator_cuff", "traps"], ["elbows_drop", "leans_back", "rotation_missing"]),
  "gym.upright_row": ex("upright_row", "full", "front", ["side_delts", "traps"], ["biceps"], ["above_shoulder", "shrugs", "torso_swings", "uneven_arms"]),

  // Gym: arms
  "gym.barbell_curl": ex("curl", "full", "side", ["biceps"], ["forearms"], ["torso_swings", "elbow_drifts", "no_full_stretch", "drops_fast"]),
  "gym.dumbbell_curl": ex("curl", "full", "side", ["biceps"], ["forearms"], ["torso_swings", "elbow_drifts", "no_full_stretch"], { textOf: "home.bicep_curls" }),
  "gym.hammer_curl": ex("curl", "full", "side", ["biceps"], ["forearms"], ["elbow_drifts", "torso_swings", "no_full_stretch"], { textOf: "home.hammer_curls" }),
  "gym.preacher_curl": ex("curl", "partial", "side", ["biceps"], ["forearms"], ["arm_leaves_pad", "torso_swings", "drops_fast"]),
  "gym.machine_preacher_curl": ex("curl", "partial", "side", ["biceps"], ["forearms"], ["arm_leaves_pad", "no_full_stretch", "drops_fast"]),
  "gym.bayesian_curl": ex("curl", "full", "side", ["biceps"], ["forearms"], ["elbow_drifts", "no_full_stretch", "torso_swings"]),
  "gym.spider_curl": ex("curl", "partial", "side", ["biceps"], ["forearms"], ["elbow_drifts", "leaves_pad", "no_full_stretch"]),
  "gym.triceps_pushdown": ex("pushdown", "full", "side", ["triceps"], ["forearms", "abs"], ["elbow_drifts", "torso_swings", "arms_not_straight", "wrist_bends"]),
  "gym.overhead_triceps_extension": ex("extension", "full", "side", ["triceps"], ["stabilizers", "abs"], ["leans_back", "elbows_flare", "partial_depth"]),
  "gym.skull_crusher": ex("extension", "partial", "side", ["triceps"], ["forearms"], ["drops_fast", "elbow_drifts", "elbows_flare", "wrist_bends"]),
  "gym.close_grip_bench_press": ex("close_press", "partial", "diagonal", ["triceps"], ["chest", "front_delts"], ["elbows_flare", "hands_too_narrow", "uneven_arms", "partial_depth"], { breath: "brace" }),
  "gym.dumbbell_kickbacks": ex("kickback_arm", "full", "side", ["triceps"], ["rear_delts", "abs"], ["elbow_drifts", "arms_not_straight", "rushes"]),

  // Gym: legs
  "gym.goblet_squat": ex("squat", "full", "diagonal", ["quads", "glutes"], ["inner_thighs", "upper_back", "abs"], ["knees_cave", "chest_drops", "heels_lift", "partial_depth"]),
  "gym.barbell_squat": ex("squat", "partial", "diagonal", ["quads", "glutes"], ["inner_thighs", "lower_back", "abs"], ["knees_cave", "chest_drops", "heels_lift", "partial_depth"]),
  "gym.leg_press": ex("leg_press", "partial", "side", ["quads", "glutes"], ["hamstrings", "inner_thighs"], ["pelvis_tucks", "knee_locks", "partial_depth"]),
  "gym.lunge": ex("lunge", "full", "side", ["quads", "glutes"], ["hamstrings", "stabilizers"], ["knee_caves", "partial_depth", "step_length_off"]),
  "gym.step_up": ex("step_up", "partial", "side", ["quads", "glutes"], ["hamstrings", "stabilizers"], ["chest_drops", "hips_not_open", "knee_caves", "drops_fast"]),
  "gym.leg_extension": ex("leg_extension", "partial", "side", ["quads"], [], ["drops_fast", "hips_lift", "partial_top"]),
  "gym.leg_curl": ex("leg_curl", "partial", "side", ["hamstrings"], ["calves"], ["hips_lift", "partial_top", "drops_fast"]),
  "gym.romanian_deadlift": ex("hip_hinge", "partial", "side", ["hamstrings", "glutes"], ["lower_back", "grip"], ["back_rounds", "knee_angle_changes", "bar_drifts"]),
  "gym.dumbbell_romanian_deadlift": ex("hip_hinge", "partial", "side", ["hamstrings", "glutes"], ["lower_back", "grip"], ["back_rounds", "knee_angle_changes", "bar_drifts"]),
  "gym.sumo_deadlift": ex("floor_pull", "partial", "front", ["glutes", "inner_thighs", "quads"], ["lower_back", "upper_back", "grip"], ["back_rounds", "knees_cave", "stance_too_wide"]),
  "gym.hip_thrust": ex("hip_thrust", "full", "side", ["glutes"], ["hamstrings", "quads", "abs"], ["back_arches", "hips_not_open", "drops_fast"]),
  "gym.cable_glute_kickback": ex("kickback_leg", "full", "side", ["glutes"], ["hamstrings", "abs"], ["back_arches", "torso_swings", "rushes"]),
  "gym.hip_abduction_machine": ex("abduction", "partial", "front", ["side_glutes"], ["glutes"], ["drops_fast", "torso_swings", "partial_top"]),
  "gym.bulgarian_split_squat": ex("lunge", "full", "side", ["quads", "glutes"], ["stabilizers", "hamstrings"], ["heels_lift", "chest_drops", "partial_depth"]),
  "gym.calf_raise": ex("calf", "partial", "side", ["calves"], [], ["heel_not_low", "knees_bend", "drops_fast"]),
  "gym.seated_calf_raise": ex("calf", "partial", "side", ["deep_calves"], [], ["heel_not_low", "partial_top", "rushes"]),
  "gym.standing_calf_raise": ex("calf", "partial", "side", ["calves"], ["deep_calves"], ["heel_not_low", "knees_bend", "rushes"]),
  "gym.hack_squat": ex("hack_squat", "partial", "side", ["quads"], ["glutes", "hamstrings"], ["leaves_pad", "knee_locks", "partial_depth"]),

  // Gym: core
  "gym.weighted_crunch": ex("crunch", "partial", "side", ["abs"], ["obliques"], ["pulls_neck", "arms_swing", "drops_fast"]),
  "gym.hanging_leg_raise": ex("hanging_leg_raise", "full", "side", ["abs"], ["hip_flexors", "grip"], ["torso_swings", "no_hip_curl", "drops_fast"]),
  "gym.leg_raise": ex("leg_raise", "full", "side", ["abs"], ["hip_flexors"], ["low_back_lifts", "drops_fast", "rushes"], { textOf: "home.leg_raises" }),
  "gym.cable_crunch": ex("cable_crunch", "full", "side", ["abs"], ["obliques"], ["hips_move", "arms_swing", "partial_top"]),
  "gym.dragon_sit_up": ex("dragon_flag", "partial", "side", ["abs"], ["lats", "glutes", "lower_back"], ["back_arches", "hip_bends", "drops_fast"]),
  "gym.decline_sit_up": ex("sit_up", "full", "side", ["abs"], ["hip_flexors"], ["back_arches", "drops_fast", "arms_swing"]),
  "gym.flutter_kicks": ex("flutter", "partial", "side", ["abs"], ["hip_flexors", "quads"], ["low_back_lifts", "knees_bend", "kicks_too_big"], { textOf: "home.flutter_kicks" }),
  "gym.russian_twist_weighted": ex("twist", "partial", "front", ["obliques"], ["abs", "hip_flexors"], ["back_rounds", "arms_only", "rushes"]),
  "gym.hyperextension_weighted": ex("back_extension", "full", "side", ["glutes", "hamstrings"], ["lower_back"], ["overextends_top", "back_rounds", "rushes"]),
  "gym.plank_with_plate": ex("plank", "full", "side", ["abs"], ["glutes", "shoulders", "lower_back"], ["hips_sag", "hips_high", "neck_off_line"]),

  // Gym: traps
  "gym.barbell_shrug": ex("shrug", "partial", "front", ["traps"], ["grip"], ["arms_bend", "partial_top", "rushes"]),
  "gym.dumbbell_shrug": ex("shrug", "full", "front", ["traps"], ["grip"], ["arms_bend", "rolls_shoulders", "rushes"]),
  "gym.cable_shrug": ex("shrug", "partial", "side", ["traps"], ["grip"], ["arms_bend", "leans_back", "no_pause"]),
  "gym.rack_pull": ex("rack_pull", "partial", "side", ["glutes", "lower_back", "traps"], ["hamstrings", "grip"], ["back_rounds", "overextends_top", "hips_not_open"]),
  "gym.trap_bar_shrug": ex("shrug", "partial", "front", ["traps"], ["grip", "upper_back"], ["arms_bend", "shoulders_forward", "drops_fast"]),

  // Gym: forearms
  "gym.wrist_curl": ex("wrist", "timer", "side", ["forearms"], ["grip"], ["forearm_lifts", "rushes"]),
  "gym.reverse_wrist_curl": ex("wrist", "timer", "side", ["forearms"], ["grip"], ["too_heavy", "forearm_lifts"]),
  "gym.reverse_curl": ex("curl", "full", "side", ["forearms"], ["biceps"], ["wrist_bends", "elbow_drifts", "torso_swings"]),
  "gym.farmers_walk": ex("carry", "timer", "front", ["grip", "traps", "abs"], ["glutes", "quads", "shoulders"], ["lifts_with_back", "leans_sideways", "shoulders_forward"]),
  "gym.plate_pinch": ex("pinch", "timer", "side", ["grip"], ["forearms"], ["weak_pinch"]),
};
