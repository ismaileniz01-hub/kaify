import type { Frame } from "@/lib/form-coach/frame";
import { L, midOf, type Build } from "./body";

export type MoveId =
  | "squat" | "curl" | "press" | "pushup" | "rdl" | "lunge" | "row" | "raise" | "lat"
  | "bench" | "bridge" | "thrust" | "pullup" | "pushdown"
  | "deadlift" | "frontraise" | "upright" | "situp" | "ohext" | "legraise" | "hangraise" | "sidelunge"
  | "fly" | "legext"
  | "legcurl" | "legpress" | "abduct" | "seatrow" | "invrow" | "chestpress" | "dips" | "trikick" | "skull" | "reardelt" | "preacher";
/** One arm of a curl or a front raise is judged by itself, the other movements as a whole. */
export type Limb = "both" | "left" | "right";

/** The mistakes each movement was taught, in the order of the outputs of its model. */
export const FAULTS = {
  squat: ["partial_depth", "knees_cave", "chest_drops", "heels_lift", "leans_sideways"],
  curl: ["torso_swings", "elbow_drifts", "no_full_stretch", "partial_top"],
  press: ["forearm_tilts", "uneven_arms", "no_full_stretch", "partial_top", "leans_back"],
  pushup: ["partial_depth", "hips_sag", "hips_high", "no_lockout", "elbows_flare"],
  rdl: ["partial_depth", "knees_bend", "bar_drifts", "hips_not_open"],
  lunge: ["partial_depth", "knees_cave", "chest_drops", "leans_sideways"],
  row: ["torso_rises", "partial_pull", "no_full_stretch", "too_upright"],
  raise: ["above_shoulder", "partial_top", "torso_swings", "uneven_arms", "elbow_bends"],
  lat: ["partial_pull", "no_full_stretch", "torso_swings", "behind_neck"],
  bench: ["partial_depth", "no_lockout", "elbows_flare", "uneven_arms"],
  bridge: ["partial_top", "knees_cave", "feet_far"],
  thrust: ["partial_top", "knees_cave", "feet_far"],
  pullup: ["partial_pull", "no_full_stretch", "torso_swings"],
  pushdown: ["elbow_drifts", "torso_swings", "no_lockout", "partial_top"],
  deadlift: ["hips_first", "hips_not_open", "bar_drifts"],
  frontraise: ["above_shoulder", "partial_top", "torso_swings", "elbow_bends"],
  upright: ["partial_pull", "too_high", "torso_swings"],
  situp: ["partial_top", "no_full_stretch", "feet_lift"],
  ohext: ["partial_depth", "no_lockout", "elbows_flare", "elbow_drifts"],
  legraise: ["partial_top", "knees_bend", "no_full_stretch"],
  hangraise: ["partial_top", "torso_swings"],
  sidelunge: ["partial_depth", "knees_cave", "chest_drops"],
  fly: ["partial_top", "elbow_bends", "too_far_back", "torso_swings"],
  legext: ["partial_top", "no_full_stretch", "torso_swings"],
  legcurl: ["partial_top", "no_full_stretch", "torso_swings"],
  legpress: ["partial_depth", "knees_cave"],
  abduct: ["partial_top", "torso_swings"],
  seatrow: ["torso_swings", "partial_pull", "no_full_stretch"],
  invrow: ["hips_sag", "partial_pull", "no_full_stretch"],
  chestpress: ["partial_top", "no_full_stretch", "torso_swings"],
  dips: ["partial_depth", "no_lockout"],
  trikick: ["elbow_drifts", "no_lockout"],
  skull: ["elbow_drifts", "partial_depth", "no_lockout"],
  reardelt: ["partial_top", "elbow_bends", "torso_rises"],
  preacher: ["no_full_stretch", "partial_top", "elbow_drifts"],
} as const satisfies Record<MoveId, readonly string[]>;
/**
 * More mistakes, seen by a second small model that was taught later, in the order of its outputs. The first model stays as
 * it was proven. The last one is measured with the clock, not seen.
 */
export const EXTRAS = {
  squat: ["hips_first", "not_upright", "drops_fast"],
  sidelunge: ["other_knee_bends", "drops_fast"],
  deadlift: ["arms_bend", "leans_back", "hips_low"],
  thrust: ["back_arches", "feet_near", "no_full_stretch", "drops_fast"],
  bridge: ["back_arches", "feet_near", "no_full_stretch", "drops_fast"],
  legext: ["uneven_legs", "drops_fast"],
  pushup: ["hands_far", "head_drops"],
  pullup: ["legs_kick", "uneven_arms", "drops_fast"],
  press: ["legs_push", "hands_forward", "drops_fast"],
  raise: ["arms_forward", "hands_lead", "drops_fast"],
  curl: ["elbows_flare", "drops_fast"],
  legraise: ["uneven_legs", "drops_fast"],
  hangraise: ["no_full_stretch", "drops_fast"],
} as const satisfies Partial<Record<MoveId, readonly string[]>>;
/** Told by the angles of the joints alone (joints.ts): too much of a movement, or a stance that does not fit. */
export const BEYOND = {
  squat: ["too_deep", "feet_wide", "feet_narrow"],
  sidelunge: ["too_deep", "feet_wide", "feet_narrow"],
  press: ["hands_wide"],
} as const satisfies Partial<Record<MoveId, readonly string[]>>;
export type FaultId = (typeof FAULTS)[MoveId][number] | (typeof EXTRAS)[keyof typeof EXTRAS][number] | (typeof BEYOND)[keyof typeof BEYOND][number];
const more = (list: Partial<Record<MoveId, readonly FaultId[]>>, move: MoveId) => list[move] ?? [];
/** Everything that can be said about a rep of this movement. */
export const faultsOf = (move: MoveId): readonly FaultId[] => [...FAULTS[move], ...more(EXTRAS, move), ...more(BEYOND, move)];
export const MOVES = Object.keys(FAULTS) as MoveId[];
/** Movements whose judge was proven on people it had never seen. Only these are shown and have a model. */
export const GROUPS = {
  legs: ["squat", "sidelunge", "deadlift", "thrust", "bridge", "legext"],
  chest: ["pushup"],
  back: ["pullup"],
  shoulders: ["press", "raise"],
  arms: ["curl"],
  core: ["legraise", "hangraise"],
} as const satisfies Record<string, readonly MoveId[]>;
export type Group = keyof typeof GROUPS;
export type ReadyId = (typeof GROUPS)[Group][number];
export const READY: readonly ReadyId[] = Object.values(GROUPS).flat();

type Rule = {
  limbs: readonly Limb[];
  /** Left points that must be seen. One half of the body is enough. */
  needed: readonly number[];
  /**
   * Hips above the ankles, shoulders above the ankles, trunk upright, legs above the hips, ankles above the knees, or a mean of arm joints above the
   * shoulders, as a share of the full length. The last four are no heights but
   * distances in space: hand from hand and hand from shoulder in arm lengths, foot from hip and knee from knee in leg lengths.
   */
  height: "hips" | "tall" | "trunk" | "legs" | "shins" | "kick" | "overhead" | "apart" | "reach" | "stretch" | "knees" | readonly number[];
  /** That height at the start and at the turn of a complete rep. The hips are measured against the highest they have been. */
  way: readonly [number, number];
  /** Done lying down: at the start the shoulders may be this share of the trunk above the hips. Standing or sitting is about 1. */
  flat?: number;
  /** How sure the joints must be, where it was measured that less than usual is enough. */
  sure?: number;
  /** Done hanging from a bar. */
  hanging?: boolean;
  /** Hands and feet on the floor: the body does not sway. */
  propped?: boolean;
  /** Done sitting or standing: the shoulders must be at least this share of the trunk above the hips. */
  tall?: number;
  /** Many begin and end standing: a rep is over when they stand, not when the weight is down again. */
  endsAtTop?: boolean;
  /** Must be in the picture before the set begins, although a rep can be judged without it. */
  shown?: readonly number[];
  /** Nobody begins this movement more upright than this: whoever sits in front of the phone is not ready yet. */
  ready?: number;
};

const ARM = [L.shoulder, L.elbow, L.wrist, L.hip];
const LEG = [L.shoulder, L.hip, L.knee, L.ankle];
export const RULES: Record<MoveId, Rule> = {
  squat: { limbs: ["both"], needed: LEG, height: "hips", way: [1, 0.48] },
  curl: { limbs: ["left", "right"], needed: ARM, height: [L.wrist], way: [-0.97, -0.07], sure: 0.35 },
  press: { limbs: ["both"], needed: ARM, height: [L.wrist], way: [0.2, 1.13], tall: 0.7 },
  pushup: { limbs: ["both"], needed: [L.shoulder, L.elbow, L.wrist], height: [L.wrist], way: [-1, -0.4], propped: true, ready: 0.8 },
  rdl: { limbs: ["both"], needed: [...LEG, L.wrist], height: "trunk", way: [0.97, 0.3] },
  lunge: { limbs: ["both"], needed: LEG, height: "hips", way: [1, 0.5] },
  row: { limbs: ["both"], needed: [...ARM, L.knee], height: [L.elbow, L.wrist], way: [-0.75, -0.36] },
  raise: { limbs: ["both"], needed: ARM, height: [L.wrist], way: [-0.95, 0] },
  lat: { limbs: ["both"], needed: ARM, height: [L.wrist], way: [0.95, 0.1] },
  bench: { limbs: ["both"], needed: [L.shoulder, L.elbow, L.wrist], height: [L.wrist], way: [0.97, 0.35], flat: 0.8 },
  bridge: { limbs: ["both"], needed: [L.shoulder, L.hip, L.knee], height: "trunk", way: [0.02, -0.4], flat: 0.5, shown: [L.ankle], ready: 0.5 },
  thrust: { limbs: ["both"], needed: [L.shoulder, L.hip, L.knee], height: "trunk", way: [0.72, 0.03], shown: [L.ankle], ready: 0.9 },
  pullup: { limbs: ["both"], needed: ARM, height: [L.wrist], way: [0.95, 0.1], hanging: true },
  pushdown: { limbs: ["both"], needed: ARM, height: [L.wrist], way: [-0.45, -0.95] },
  deadlift: { limbs: ["both"], needed: LEG, height: "tall", way: [0.55, 0.98], endsAtTop: true },
  frontraise: { limbs: ["left", "right"], needed: ARM, height: [L.wrist], way: [-0.95, 0] },
  upright: { limbs: ["both"], needed: ARM, height: [L.elbow, L.wrist], way: [-0.73, -0.1] },
  situp: { limbs: ["both"], needed: [L.shoulder, L.hip, L.knee], height: "trunk", way: [0.1, 0.9], flat: 0.5 },
  ohext: { limbs: ["both"], needed: ARM, height: "overhead", way: [0, 1] },
  legraise: { limbs: ["both"], needed: [L.hip, L.knee, L.ankle], height: "legs", way: [0, 0.7], flat: 0.5, ready: 0.5 },
  hangraise: { limbs: ["both"], needed: [L.shoulder, L.hip, L.knee], height: "legs", way: [-0.72, -0.1], hanging: true },
  sidelunge: { limbs: ["both"], needed: LEG, height: "hips", way: [1, 0.55] },
  fly: { limbs: ["both"], needed: ARM, height: "apart", way: [2.4, 0.45] },
  legext: { limbs: ["both"], needed: [L.hip, L.knee, L.ankle], height: "kick", way: [0, 1] },
  legcurl: { limbs: ["both"], needed: [L.hip, L.knee, L.ankle], height: "shins", way: [-0.25, -0.95] },
  legpress: { limbs: ["both"], needed: [L.hip, L.knee, L.ankle], height: "stretch", way: [0.96, 0.58] },
  abduct: { limbs: ["both"], needed: [L.hip, L.knee], height: "knees", way: [0.25, 0.85] },
  seatrow: { limbs: ["both"], needed: ARM, height: "reach", way: [0.98, 0.5] },
  invrow: { limbs: ["both"], needed: ARM, height: "reach", way: [0.98, 0.5] },
  chestpress: { limbs: ["both"], needed: ARM, height: "reach", way: [0.55, 0.97] },
  dips: { limbs: ["both"], needed: ARM, height: [L.wrist], way: [-0.97, -0.5] },
  trikick: { limbs: ["both"], needed: ARM, height: "reach", way: [0.68, 0.98] },
  skull: { limbs: ["both"], needed: [L.shoulder, L.elbow, L.wrist], height: [L.wrist], way: [0.95, 0.15], flat: 0.5 },
  reardelt: { limbs: ["both"], needed: ARM, height: "apart", way: [0.8, 2] },
  preacher: { limbs: ["left", "right"], needed: ARM, height: [L.wrist], way: [-0.65, -0.1] },
};

/** How far a knee is stretched, 180 is a straight leg. */
export function bendOf(world: Frame["world"], side: 0 | 1): number {
  const [hip, knee, ankle] = [L.hip, L.knee, L.ankle].map((joint) => world[joint + side]);
  const [a, b] = [hip, ankle].map((end) => [end.x - knee.x, end.y - knee.y, end.z - knee.z]);
  const cosine = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b) || 1);
  return (Math.acos(Math.min(1, Math.max(-1, cosine))) * 180) / Math.PI;
}

/**
 * Heights look the same from every side, so reps are found wherever the phone stands. For the hips, `most` is the
 * largest stretch seen so far.
 */
export function heightOf(move: MoveId, limb: Limb, { points, world }: Frame, build: Build): number {
  const { height } = RULES[move];
  if (height === "hips") return (midOf(points, L.hip).y - midOf(points, L.ankle).y) / (build.leg * build.scale);
  // From the front the trunk of somebody who stands looks shorter than when it begins to tilt. The shoulders rise all the way.
  if (height === "tall") return (midOf(points, L.shoulder).y - midOf(points, L.ankle).y) / ((build.torso + build.leg) * build.scale);
  if (height === "trunk") return (midOf(points, L.shoulder).y - midOf(points, L.hip).y) / (build.torso * build.scale);
  if (height === "legs") return ((midOf(points, L.knee).y + midOf(points, L.ankle).y) / 2 - midOf(points, L.hip).y) / (build.leg * build.scale);
  if (height === "shins") return (midOf(points, L.ankle).y - midOf(points, L.knee).y) / ((build.leg / 2) * build.scale);
  // The height of the foot alone loses short leg extensions, the bend of the knee those seen from the front.
  if (height === "kick") {
    const shins = (midOf(points, L.ankle).y - midOf(points, L.knee).y) / ((build.leg / 2) * build.scale);
    return ((shins + 0.95) / 0.7 + (bendOf(world, 0) + bendOf(world, 1) - 190) / 140) / 2;
  }
  const gap = (a: number, b: number) => Math.hypot(world[a].x - world[b].x, world[a].y - world[b].y, world[a].z - world[b].z);
  if (height === "apart") return gap(L.wrist, L.wrist + 1) / build.arm;
  // A rope is pulled forward more than up, and hands behind the head are often guessed: neither measure is enough alone.
  if (height === "overhead") {
    const high = (midOf(points, L.wrist).y - midOf(points, L.shoulder).y) / (build.arm * build.scale);
    const reach = (gap(L.shoulder, L.wrist) + gap(L.shoulder + 1, L.wrist + 1)) / 2 / build.arm;
    return ((2 * (0.95 - high)) / 0.6 + (0.98 - reach) / 0.38) / 3;
  }
  if (height === "knees") return gap(L.knee, L.knee + 1) / build.leg;
  if (height === "reach") return (gap(L.shoulder, L.wrist) + gap(L.shoulder + 1, L.wrist + 1)) / 2 / build.arm;
  if (height === "stretch") return (gap(L.hip, L.ankle) + gap(L.hip + 1, L.ankle + 1)) / 2 / build.leg;
  const arm = (side: 0 | 1) =>
    height.reduce((sum, joint) => sum + points[joint + side].y - points[L.shoulder + side].y, 0) / height.length / (build.arm * build.scale);
  return limb === "both" ? (arm(0) + arm(1)) / 2 : arm(limb === "left" ? 0 : 1);
}

/** How far a rep is: 0 at the start, about 1 when it is complete. */
export function progressOf(move: MoveId, height: number, most: number): number {
  const { height: kind, way: [start, turn] } = RULES[move];
  return ((kind === "hips" ? height / most : height) - start) / (turn - start);
}
