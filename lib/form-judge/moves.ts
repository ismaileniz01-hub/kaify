import type { Frame } from "@/lib/form-coach/frame";
import { L, midOf, type Build } from "./body";

export type MoveId =
  | "squat" | "curl" | "press" | "pushup" | "rdl" | "lunge" | "row" | "raise" | "lat"
  | "bench" | "bridge" | "thrust" | "pullup" | "pushdown"
  | "deadlift" | "frontraise" | "upright" | "situp" | "ohext" | "legraise" | "hangraise" | "sidelunge";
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
} as const satisfies Record<MoveId, readonly string[]>;
export type FaultId = (typeof FAULTS)[MoveId][number];
export const MOVES = Object.keys(FAULTS) as MoveId[];
/** Movements whose judge was proven on people it had never seen. Only these are shown and have a model. */
export const READY = ["squat", "curl", "press", "pushup", "lunge", "row", "raise", "lat"] as const satisfies readonly MoveId[];
export type ReadyId = (typeof READY)[number];

type Rule = {
  limbs: readonly Limb[];
  /** Left points that must be seen. One half of the body is enough. */
  needed: readonly number[];
  /** Hips above the ankles, trunk upright, legs above the hips, or a mean of arm joints above the shoulders, as a share of the full length. */
  height: "hips" | "trunk" | "legs" | readonly number[];
  /** That height at the start and at the turn of a complete rep. The hips are measured against the highest they have been. */
  way: readonly [number, number];
};

const ARM = [L.shoulder, L.elbow, L.wrist, L.hip];
const LEG = [L.shoulder, L.hip, L.knee, L.ankle];
export const RULES: Record<MoveId, Rule> = {
  squat: { limbs: ["both"], needed: LEG, height: "hips", way: [1, 0.48] },
  curl: { limbs: ["left", "right"], needed: ARM, height: [L.wrist], way: [-0.97, -0.07] },
  press: { limbs: ["both"], needed: ARM, height: [L.wrist], way: [0.2, 1.13] },
  pushup: { limbs: ["both"], needed: [L.shoulder, L.elbow, L.wrist], height: [L.wrist], way: [-1, -0.4] },
  rdl: { limbs: ["both"], needed: [...LEG, L.wrist], height: "trunk", way: [0.97, 0.3] },
  lunge: { limbs: ["both"], needed: LEG, height: "hips", way: [1, 0.5] },
  row: { limbs: ["both"], needed: [...ARM, L.knee], height: [L.elbow, L.wrist], way: [-0.75, -0.36] },
  raise: { limbs: ["both"], needed: ARM, height: [L.wrist], way: [-0.95, 0] },
  lat: { limbs: ["both"], needed: ARM, height: [L.wrist], way: [0.95, 0.1] },
  bench: { limbs: ["both"], needed: [L.shoulder, L.elbow, L.wrist], height: [L.wrist], way: [0.97, 0.35] },
  bridge: { limbs: ["both"], needed: [L.shoulder, L.hip, L.knee], height: "trunk", way: [0.02, -0.4] },
  thrust: { limbs: ["both"], needed: [L.shoulder, L.hip, L.knee], height: "trunk", way: [0.72, 0.03] },
  pullup: { limbs: ["both"], needed: ARM, height: [L.wrist], way: [0.95, 0.1] },
  pushdown: { limbs: ["both"], needed: ARM, height: [L.wrist], way: [-0.45, -0.95] },
  deadlift: { limbs: ["both"], needed: LEG, height: "trunk", way: [0.5, 0.98] },
  frontraise: { limbs: ["left", "right"], needed: ARM, height: [L.wrist], way: [-0.95, 0] },
  upright: { limbs: ["both"], needed: ARM, height: [L.elbow, L.wrist], way: [-0.73, -0.1] },
  situp: { limbs: ["both"], needed: [L.shoulder, L.hip, L.knee], height: "trunk", way: [0.1, 0.9] },
  ohext: { limbs: ["both"], needed: ARM, height: [L.wrist], way: [0.95, 0.35] },
  legraise: { limbs: ["both"], needed: [L.hip, L.knee, L.ankle], height: "legs", way: [0, 0.7] },
  hangraise: { limbs: ["both"], needed: [L.shoulder, L.hip, L.knee], height: "legs", way: [-0.72, -0.1] },
  sidelunge: { limbs: ["both"], needed: LEG, height: "hips", way: [1, 0.55] },
};

/**
 * Heights look the same from every side, so reps are found wherever the phone stands. For the hips, `most` is the
 * largest stretch seen so far.
 */
export function heightOf(move: MoveId, limb: Limb, { points }: Frame, build: Build): number {
  const { height } = RULES[move];
  if (height === "hips") return (midOf(points, L.hip).y - midOf(points, L.ankle).y) / (build.leg * build.scale);
  if (height === "trunk") return (midOf(points, L.shoulder).y - midOf(points, L.hip).y) / (build.torso * build.scale);
  if (height === "legs") return ((midOf(points, L.knee).y + midOf(points, L.ankle).y) / 2 - midOf(points, L.hip).y) / (build.leg * build.scale);
  const arm = (side: 0 | 1) =>
    height.reduce((sum, joint) => sum + points[joint + side].y - points[L.shoulder + side].y, 0) / height.length / (build.arm * build.scale);
  return limb === "both" ? (arm(0) + arm(1)) / 2 : arm(limb === "left" ? 0 : 1);
}

/** How far a rep is: 0 at the start, about 1 when it is complete. */
export function progressOf(move: MoveId, height: number, most: number): number {
  const { height: kind, way: [start, turn] } = RULES[move];
  return ((kind === "hips" ? height / most : height) - start) / (turn - start);
}
