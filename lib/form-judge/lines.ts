import type { Line } from "@/lib/form-coach/body-lines";
import type { FaultId, Limb, MoveId } from "./moves";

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
  too_far_back: UPPER_ARM,
  not_upright: [...TORSO, ...THIGH],
  drops_fast: [...TORSO, ...THIGH],
  other_knee_bends: [...THIGH, ...both([25, 27])],
  arms_bend: [...UPPER_ARM, ...FOREARM],
  hips_low: [...TORSO, ...THIGH],
  back_arches: TORSO,
  feet_near: both([25, 27]),
  uneven_legs: [...THIGH, ...both([25, 27])],
  hands_far: [...UPPER_ARM, ...FOREARM],
  head_drops: [[0, 11], [0, 12]],
  legs_kick: [...THIGH, ...both([25, 27])],
  legs_push: [...THIGH, ...both([25, 27])],
  hands_forward: [...UPPER_ARM, ...FOREARM],
  arms_forward: [...UPPER_ARM, ...FOREARM],
  hands_lead: FOREARM,
  too_deep: [...THIGH, ...both([25, 27])],
  feet_wide: both([25, 27]),
  feet_narrow: both([25, 27]),
  hands_wide: [...UPPER_ARM, ...FOREARM],
};

const LEG = [...THIGH, ...both([25, 27])];
const HIPS = [...TORSO, ...THIGH];
/** Mistakes that sit elsewhere in some movements: half of a leg curl is no matter of the arms. */
const ELSEWHERE: Partial<Record<MoveId, Partial<Record<FaultId, Line[]>>>> = {
  pushup: { partial_depth: PARTS.no_lockout },
  curl: { drops_fast: PARTS.no_lockout },
  press: { drops_fast: PARTS.no_lockout },
  raise: { drops_fast: PARTS.no_lockout },
  pullup: { drops_fast: PARTS.no_lockout },
  bench: { partial_depth: PARTS.no_lockout },
  ohext: { partial_depth: PARTS.no_lockout },
  skull: { partial_depth: PARTS.no_lockout },
  dips: { partial_depth: PARTS.no_lockout },
  bridge: { partial_top: HIPS, no_full_stretch: HIPS },
  thrust: { partial_top: HIPS, no_full_stretch: HIPS },
  situp: { partial_top: TORSO, no_full_stretch: TORSO },
  legraise: { partial_top: LEG, no_full_stretch: LEG, drops_fast: LEG },
  hangraise: { partial_top: LEG, no_full_stretch: LEG, drops_fast: LEG },
  legext: { partial_top: LEG, no_full_stretch: LEG, drops_fast: LEG },
  legcurl: { partial_top: LEG, no_full_stretch: LEG },
  legpress: { partial_depth: LEG },
  abduct: { partial_top: THIGH },
};

/** Odd point numbers are on the left of the body. */
export function linesFor(move: MoveId, fault: FaultId, limb: Limb): Line[] {
  const isArm = (line: Line) => line.every((i) => i >= 11 && i <= 16);
  return (ELSEWHERE[move]?.[fault] ?? PARTS[fault]).filter((line) => limb === "both" || !isArm(line) || line[0] % 2 === (limb === "left" ? 1 : 0));
}
