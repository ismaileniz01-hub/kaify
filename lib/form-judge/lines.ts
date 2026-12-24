import type { Line } from "@/lib/form-coach/body-lines";
import type { FaultId, Limb } from "./moves";

const both = (...lines: Line[]): Line[] => lines.flatMap(([a, b]): Line[] => [[a, b], [a + 1, b + 1]]);
const TORSO = both([11, 23]);
const UPPER_ARM = both([11, 13]);
const FOREARM = both([13, 15]);
const THIGH = both([23, 25]);

/** The part of the body that has to change. Left lines first, the right one follows. */
const PARTS: Record<FaultId, Line[]> = {
  partial_depth: THIGH,
  knees_cave: [...THIGH, ...both([25, 27])],
  chest_drops: TORSO,
  heels_lift: both([27, 29], [29, 31]),
  leans_sideways: [...TORSO, [23, 24]],
  torso_swings: TORSO,
  elbow_drifts: UPPER_ARM,
  no_full_stretch: [...UPPER_ARM, ...FOREARM],
  partial_top: [...UPPER_ARM, ...FOREARM],
  forearm_tilts: FOREARM,
  uneven_arms: [...UPPER_ARM, ...FOREARM],
  leans_back: TORSO,
  hips_sag: [...TORSO, ...THIGH],
  hips_high: [...TORSO, ...THIGH],
  no_lockout: [...UPPER_ARM, ...FOREARM],
  elbows_flare: UPPER_ARM,
  knees_bend: [...THIGH, ...both([25, 27])],
  bar_drifts: [...UPPER_ARM, ...FOREARM],
  hips_not_open: [...TORSO, ...THIGH],
  torso_rises: TORSO,
  partial_pull: [...UPPER_ARM, ...FOREARM],
  too_upright: TORSO,
  above_shoulder: [...UPPER_ARM, ...FOREARM],
  elbow_bends: [...UPPER_ARM, ...FOREARM],
  behind_neck: [...UPPER_ARM, ...FOREARM],
  feet_far: both([25, 27]),
  hips_first: [...TORSO, ...THIGH],
  too_high: [...UPPER_ARM, ...FOREARM],
  feet_lift: both([25, 27]),
};

/** Odd point numbers are on the left of the body. */
export function linesFor(fault: FaultId, limb: Limb): Line[] {
  const isArm = (line: Line) => line.every((i) => i >= 11 && i <= 16);
  return PARTS[fault].filter((line) => limb === "both" || !isArm(line) || line[0] % 2 === (limb === "left" ? 1 : 0));
}
