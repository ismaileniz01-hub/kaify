import type { SignalDef } from "./types";

/** Every number the analyser may compute. Lengths are ratios, so camera distance does not matter. */
export const SIGNALS = {
  elbow: { kind: "angle", a: "shoulder", b: "elbow", c: "wrist" },
  /** Upper arm against the torso: 0 hangs by the side, 180 is overhead. */
  arm_swing: { kind: "swing" },
  arm_raise: { kind: "angle", a: "hip", b: "shoulder", c: "elbow" },
  hip: { kind: "angle", a: "shoulder", b: "hip", c: "knee" },
  knee: { kind: "angle", a: "hip", b: "knee", c: "ankle" },
  /** 180 is a straight line from the forearm to the knuckles. */
  wrist: { kind: "angle", a: "elbow", b: "wrist", c: "hand" },
  neck: { kind: "angle", a: "ear", b: "shoulder", c: "hip" },
  torso_tilt: { kind: "tilt", from: "hip", to: "shoulder" },
  torso_lean: { kind: "lean", from: "hip", to: "shoulder" },
  upper_arm_tilt: { kind: "tilt", from: "shoulder", to: "elbow" },
  /** 0 is an upright forearm with the hand on top, 90 a level one. */
  forearm_tilt: { kind: "tilt", from: "elbow", to: "wrist" },
  /** How far the elbow sits below the shoulder along the torso: 0 is a fully flared arm, also when lying or bent over. */
  elbow_below_shoulder: { kind: "along", a: "shoulder", b: "elbow", from: "shoulder", to: "hip" },
  /** On a bench: how far the hand is closer to the hips (or, negative, to the head) than the elbow. */
  hand_towards_hip: { kind: "along", a: "elbow", b: "wrist", from: "shoulder", to: "hip" },
  /** Rounding pushes the middle of the back outwards, a hollow pulls the waist in. */
  back_middle: { kind: "back", low: 0.4, high: 0.7 },
  back_hollow: { kind: "back", low: 0.7, high: 0.8, minus: [0.4, 0.5] },
  /** Grows when the shoulder is pulled up towards the ear. */
  shoulder_rise: { kind: "along", a: "hip", b: "shoulder", from: "hip", to: "shoulder" },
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
  wrist_ahead_of_hip: { kind: "gap", a: "wrist", b: "hip", axis: "forward", per: ["shoulder", "hip"] },
  wrist_ahead_of_knee: { kind: "gap", a: "wrist", b: "knee", axis: "forward", per: ["knee", "ankle"] },
  hip_ahead_of_wrist: { kind: "gap", a: "hip", b: "wrist", axis: "forward", per: ["shoulder", "hip"] },
  knee_ahead_of_toe: { kind: "gap", a: "knee", b: "toe", axis: "forward", per: ["knee", "ankle"] },
  shoulder_to_knee: { kind: "gap", a: "shoulder", b: "knee", axis: "xy", per: ["shoulder", "hip"] },
  heel_lift: { kind: "gap", a: "heel", b: "toe", axis: "y", per: ["knee", "ankle"] },
  wrist_spread: { kind: "gap", a: "leftWrist", b: "rightWrist", axis: "x", per: ["leftShoulder", "rightShoulder"] },
  elbow_spread: { kind: "gap", a: "leftElbow", b: "rightElbow", axis: "x", per: ["leftShoulder", "rightShoulder"] },
  /** Arms out to the sides: straight ones reach far beyond the elbows, bent ones do not. */
  hands_past_elbows: { kind: "gap", a: "leftWrist", b: "rightWrist", axis: "x", per: ["leftElbow", "rightElbow"] },
  knee_spread: { kind: "gap", a: "leftKnee", b: "rightKnee", axis: "x", per: ["leftHip", "rightHip"] },
  /** Below 1 the knees are closer together than the feet. */
  knees_over_feet: { kind: "gap", a: "leftKnee", b: "rightKnee", axis: "x", per: ["leftAnkle", "rightAnkle"] },
  foot_spread: { kind: "gap", a: "leftAnkle", b: "rightAnkle", axis: "x", per: ["leftShoulder", "rightShoulder"] },
  step_length: { kind: "gap", a: "leftAnkle", b: "rightAnkle", axis: "x", per: ["knee", "ankle"] },
  /** Knee against the hip-ankle line of the same leg; negative falls inwards. */
  knee_line: { kind: "offset", point: "knee", from: "hip", to: "ankle" },
  /** Changes when one hand moves further than the other, whatever the camera angle. */
  hands_level: { kind: "gap", a: "leftWrist", b: "rightWrist", axis: "y", per: ["shoulder", "hip"] },
  shoulder_level: { kind: "gap", a: "leftShoulder", b: "rightShoulder", axis: "y", per: ["shoulder", "hip"] },
  /** Changes as the chest turns away from its resting direction. */
  shoulder_width: { kind: "gap", a: "leftShoulder", b: "rightShoulder", axis: "x", per: ["shoulder", "hip"] },
  hip_travel: { kind: "travel", point: "hip" },
  shoulder_travel: { kind: "travel", point: "shoulder" },
  elbow_side_diff: { kind: "sideDiff", of: "elbow" },
  elbow_height_diff: { kind: "sideDiff", of: "elbow_height" },
} as const satisfies Record<string, SignalDef>;
