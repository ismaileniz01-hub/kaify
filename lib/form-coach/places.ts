import type { Place } from "./frame";
import type { Instruction } from "./instruction";
import type { CameraView, IssueId, PatternId } from "./types";

/** Directions, in degrees, from which an exercise looks as its rules expect it, without turning the body. */
const OWN: Record<CameraView, readonly [from: number, to: number]> = {
  side: [52, 126],
  front: [0, 35],
  diagonal: [16, 72],
  back: [148, 180],
  head: [120, 180],
  // From above there is no direction.
  above: [0, 180],
};
export const isOwnDirection = (view: CameraView, direction: number): boolean =>
  Math.abs(direction) >= OWN[view][0] && Math.abs(direction) <= OWN[view][1];

/**
 * The same person, filmed 1400 times in the lab from all around (docs/form-coach.md). Reps count from nearly
 * everywhere. Here the person was seen but more than 15% of the reps were wrong, mostly because a machine or
 * the body itself hides the working joint.
 */
const BLIND: Partial<Record<PatternId, readonly Place[]>> = {
  squat: ["side"],
  bent_row: ["rear", "back"],
  kickback_leg: ["back"],
  machine_press: ["front", "diagonal", "rear"],
  floor_pull: ["back"],
  face_pull: ["diagonal", "rear"],
  abduction: ["rear"],
  leg_curl: ["front", "rear"],
  leg_extension: ["front", "rear"],
  overhead_press: ["back"],
  pec_deck: ["side"],
  seated_row: ["rear"],
  calf: ["rear", "back"],
  pushdown: ["back"],
  lying_press: ["rear", "back"],
  close_press: ["front", "side", "rear", "back"],
  tilted_press: ["rear", "back"],
};

/** Where one exercise differs from the rest of its pattern: no plates at the sides, or a tower in front. */
const BLIND_FOR: Record<string, readonly Place[]> = {
  "home.bodyweight_squat": [],
  "gym.goblet_squat": [],
  "gym.assisted_pull_up": ["front"],
  "gym.dumbbell_bench_press": ["front", "rear", "back"],
  "gym.dumbbell_romanian_deadlift": ["front", "back"],
};

/**
 * Mistakes that were also found from a place the rules were not made for: at least three in four of them, and
 * almost never in a set without them. All others are told to the person as not checked.
 */
const PROVEN: Partial<Record<PatternId, Partial<Record<Place, readonly IssueId[]>>>> = {
  bent_row: { front: ["rushes", "torso_rises"], diagonal: ["partial_pull", "rushes"] },
  calf: { front: ["rushes"], diagonal: ["rushes"] },
  curl: { diagonal: ["elbow_drifts", "no_full_stretch", "torso_swings"], rear: ["torso_swings"], back: ["drops_fast"] },
  hack_squat: { diagonal: ["partial_depth"], back: ["partial_depth"] },
  hip_hinge: { front: ["knee_angle_changes"], diagonal: ["bar_drifts", "knee_angle_changes"], rear: ["knee_angle_changes"] },
  kickback_leg: { rear: ["rushes", "torso_swings"] },
  leg_curl: { diagonal: ["drops_fast"] },
  leg_extension: { diagonal: ["drops_fast", "hips_lift", "partial_top"] },
  pec_deck: { diagonal: ["drops_fast", "elbows_drop"] },
  pushdown: { diagonal: ["torso_swings"], rear: ["arms_not_straight", "elbow_drifts"] },
  raise: { rear: ["torso_swings"], back: ["above_shoulder", "torso_swings", "uneven_arms"] },
  seated_row: { diagonal: ["torso_swings"] },
  shoulder_press: { diagonal: ["forearm_tilts", "uneven_arms"], back: ["no_full_stretch"] },
  squat: { front: ["knees_cave", "partial_depth"], back: ["knees_cave"] },
  vertical_pull: { diagonal: ["forearm_tilts"] },
};

export const trustsFrom = ({ pattern }: Instruction, id: IssueId, from: Place): boolean =>
  PROVEN[pattern]?.[from]?.includes(id) ?? false;
export const canCountFrom = ({ key, pattern }: Instruction, from: Place): boolean => !(BLIND_FOR[key] ?? BLIND[pattern])?.includes(from);

/** One arm works and the body hides it from the other side, so the phone has to stand on its side. */
export const WORKS_ONE_SIDE: ReadonlySet<string> = new Set(["gym.single_arm_dumbbell_row"]);
