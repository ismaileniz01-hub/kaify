import { indexOf, type Side } from "./frame";
import type { Landmark, SignalId } from "./types";

/** Two point numbers of the pose model with a line between them. */
export type Line = readonly [number, number];

const ARM: Landmark[][] = [["shoulder", "elbow", "wrist"]];
const UPPER_ARM: Landmark[][] = [["shoulder", "elbow"]];
const TORSO: Landmark[][] = [["leftShoulder", "leftHip"], ["rightShoulder", "rightHip"]];
const LEG: Landmark[][] = [["hip", "knee", "ankle"]];
const HIP: Landmark[][] = [["shoulder", "hip", "knee"]];
const NECK: Landmark[][] = [["ear", "shoulder"]];
const SHOULDERS: Landmark[][] = [["leftShoulder", "rightShoulder"]];
const BOTH_ARMS: Landmark[][] = [["leftShoulder", "leftElbow", "leftWrist"], ["rightShoulder", "rightElbow", "rightWrist"]];
const BOTH_LEGS: Landmark[][] = [["leftHip", "leftKnee", "leftAnkle"], ["rightHip", "rightKnee", "rightAnkle"]];

/** The part of the body a person has to change when this number is wrong. */
const PARTS: Record<SignalId, Landmark[][]> = {
  elbow: ARM,
  arm_raise: UPPER_ARM,
  arm_swing: UPPER_ARM,
  hip: HIP,
  knee: LEG,
  wrist: [["elbow", "wrist", "hand"]],
  neck: NECK,
  torso_tilt: TORSO,
  torso_lean: TORSO,
  upper_arm_tilt: UPPER_ARM,
  forearm_tilt: [["elbow", "wrist"]],
  hand_towards_hip: [["elbow", "wrist"]],
  elbow_below_shoulder: UPPER_ARM,
  back_middle: TORSO,
  back_hollow: TORSO,
  shoulder_rise: NECK,
  leg_tilt: LEG,
  hip_line: HIP,
  bridge_line: HIP,
  ear_to_shoulder: NECK,
  wrist_height: ARM,
  elbow_height: UPPER_ARM,
  wrist_over_elbow: [["elbow", "wrist"]],
  wrist_to_hip: ARM,
  wrist_ahead_of_shoulder: ARM,
  wrist_ahead_of_hip: ARM,
  wrist_ahead_of_knee: ARM,
  hip_ahead_of_wrist: TORSO,
  knee_ahead_of_toe: [["knee", "ankle"]],
  shoulder_to_knee: TORSO,
  heel_lift: [["ankle", "heel", "toe", "ankle"]],
  wrist_spread: BOTH_ARMS,
  elbow_spread: BOTH_ARMS,
  hands_past_elbows: BOTH_ARMS,
  hands_level: BOTH_ARMS,
  knee_spread: BOTH_LEGS,
  knees_over_feet: BOTH_LEGS,
  foot_spread: BOTH_LEGS,
  step_length: BOTH_LEGS,
  knee_line: LEG,
  shoulder_level: SHOULDERS,
  shoulder_width: SHOULDERS,
  hip_travel: [...TORSO, ["leftHip", "rightHip"]],
  shoulder_travel: SHOULDERS,
  elbow_side_diff: BOTH_ARMS,
  elbow_height_diff: [["leftShoulder", "leftElbow"], ["rightShoulder", "rightElbow"]],
};

export function linesOf(signal: SignalId, side: Side): Line[] {
  return PARTS[signal].flatMap((chain) =>
    chain.slice(1).map((to, i): Line => [indexOf(chain[i], side), indexOf(to, side)]),
  );
}
