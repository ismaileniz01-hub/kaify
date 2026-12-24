import type { Frame } from "@/lib/form-coach/frame";
import { L, midOf, type Build } from "./body";

export type MoveId = "squat" | "curl" | "press";
/** One arm of a curl is judged by itself, a squat or a press as a whole. */
export type Limb = "both" | "left" | "right";

/** The mistakes each movement was taught, in the order of the outputs of its model. */
export const FAULTS = {
  squat: ["partial_depth", "knees_cave", "chest_drops", "heels_lift", "leans_sideways"],
  curl: ["torso_swings", "elbow_drifts", "no_full_stretch", "partial_top"],
  press: ["forearm_tilts", "uneven_arms", "no_full_stretch", "partial_top", "leans_back"],
} as const satisfies Record<MoveId, readonly string[]>;
export type FaultId = (typeof FAULTS)[MoveId][number];

export const LIMBS: Record<MoveId, readonly Limb[]> = { squat: ["both"], curl: ["left", "right"], press: ["both"] };

/**
 * How far a rep is: 0 at the start, about 1 when it is complete. Heights look the same from every side, so this
 * works wherever the phone stands. `most` is the largest stretch seen so far.
 */
export function heightOf(move: MoveId, limb: Limb, { points }: Frame, build: Build): number {
  if (move === "squat") return (midOf(points, L.hip).y - midOf(points, L.ankle).y) / (build.leg * build.scale);
  const arm = (side: 0 | 1) => (points[L.wrist + side].y - points[L.shoulder + side].y) / (build.arm * build.scale);
  return limb === "both" ? (arm(0) + arm(1)) / 2 : arm(limb === "left" ? 0 : 1);
}

export const progressOf = (move: MoveId, height: number, most: number): number =>
  move === "squat" ? (1 - height / most) / 0.52 : move === "curl" ? (height + 0.97) / 0.9 : (height - 0.2) / 0.93;
