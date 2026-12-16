import type { SignalDef } from "./types";

/** Every number the analyser may compute. Lengths are ratios, so camera distance does not matter. */
export const SIGNALS = {
  elbow: { kind: "angle", a: "shoulder", b: "elbow", c: "wrist" },
  /** Upper arm against the torso: 0 hangs by the side, 180 is overhead. */
  arm_raise: { kind: "angle", a: "hip", b: "shoulder", c: "elbow" },
  hip: { kind: "angle", a: "shoulder", b: "hip", c: "knee" },
  knee: { kind: "angle", a: "hip", b: "knee", c: "ankle" },
  /** 180 is a straight line from the forearm to the knuckles. */
  wrist: { kind: "angle", a: "elbow", b: "wrist", c: "hand" },
  neck: { kind: "angle", a: "ear", b: "shoulder", c: "hip" },
  torso_tilt: { kind: "tilt", from: "hip", to: "shoulder" },
  torso_lean: { kind: "lean", from: "hip", to: "shoulder" },
  upper_arm_tilt: { kind: "tilt", from: "shoulder", to: "elbow" },
  leg_tilt: { kind: "tilt", from: "hip", to: "ankle" },
  /** Hip against the shoulder-ankle line: negative sags, positive pikes. */
  hip_line: { kind: "offset", point: "hip", from: "shoulder", to: "ankle" },
  /** Hip against the shoulder-knee line, for bridges. */
  bridge_line: { kind: "offset", point: "hip", from: "shoulder", to: "knee" },
  ear_to_shoulder: { kind: "gap", a: "ear", b: "shoulder", axis: "y", per: ["shoulder", "hip"] },
  wrist_height: { kind: "gap", a: "wrist", b: "shoulder", axis: "y", per: ["shoulder", "hip"] },
  elbow_height: { kind: "gap", a: "elbow", b: "shoulder", axis: "y", per: ["shoulder", "hip"] },
  wrist_over_elbow: { kind: "gap", a: "wrist", b: "elbow", axis: "y", per: ["shoulder", "hip"] },
  wrist_to_hip: { kind: "gap", a: "wrist", b: "hip", axis: "xy", per: ["shoulder", "hip"] },
  wrist_ahead_of_shoulder: { kind: "gap", a: "wrist", b: "shoulder", axis: "forward", per: ["shoulder", "hip"] },
  wrist_ahead_of_knee: { kind: "gap", a: "wrist", b: "knee", axis: "forward", per: ["knee", "ankle"] },
  hip_ahead_of_wrist: { kind: "gap", a: "hip", b: "wrist", axis: "forward", per: ["shoulder", "hip"] },
  knee_ahead_of_toe: { kind: "gap", a: "knee", b: "toe", axis: "forward", per: ["knee", "ankle"] },
  shoulder_to_knee: { kind: "gap", a: "shoulder", b: "knee", axis: "xy", per: ["shoulder", "hip"] },
  heel_lift: { kind: "gap", a: "heel", b: "toe", axis: "y", per: ["knee", "ankle"] },
  wrist_spread: { kind: "gap", a: "leftWrist", b: "rightWrist", axis: "x", per: ["leftShoulder", "rightShoulder"] },
  knee_spread: { kind: "gap", a: "leftKnee", b: "rightKnee", axis: "x", per: ["leftHip", "rightHip"] },
  /** Below 1 the knees are closer together than the feet. */
  knees_over_feet: { kind: "gap", a: "leftKnee", b: "rightKnee", axis: "x", per: ["leftAnkle", "rightAnkle"] },
  foot_spread: { kind: "gap", a: "leftAnkle", b: "rightAnkle", axis: "x", per: ["leftShoulder", "rightShoulder"] },
  step_length: { kind: "gap", a: "leftAnkle", b: "rightAnkle", axis: "x", per: ["knee", "ankle"] },
  /** Knee against the hip-ankle line of the same leg; negative falls inwards. */
  knee_line: { kind: "offset", point: "knee", from: "hip", to: "ankle" },
  shoulder_level: { kind: "gap", a: "leftShoulder", b: "rightShoulder", axis: "y", per: ["shoulder", "hip"] },
  /** Changes as the chest turns away from its resting direction. */
  shoulder_width: { kind: "gap", a: "leftShoulder", b: "rightShoulder", axis: "x", per: ["shoulder", "hip"] },
  hip_travel: { kind: "travel", point: "hip" },
  shoulder_travel: { kind: "travel", point: "shoulder" },
  elbow_side_diff: { kind: "sideDiff", of: "elbow" },
  elbow_height_diff: { kind: "sideDiff", of: "elbow_height" },
} as const satisfies Record<string, SignalDef>;
