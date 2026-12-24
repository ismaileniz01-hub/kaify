import { STEPS, type Features } from "./features";
import type { FaultId, MoveId } from "./moves";

/** Why a movement was not counted. The last two are no mistake of a rep but keep it from being one. */
export type Reason = FaultId | "feet_apart" | "wrong_path";

/** Rows of the joints in the features, the left one of each pair. */
const AT = { shoulder: 3, elbow: 5, wrist: 7, hip: 9, knee: 11, ankle: 13 } as const;
const [START, TURN] = [0, STEPS / 2 - 1];
type Spot = readonly [number, number, number];

const minus = (a: Spot, b: Spot): Spot => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const size = (a: Spot) => Math.hypot(...a);
const angle = (a: Spot, b: Spot) => {
  const cosine = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (size(a) * size(b) || 1);
  return (Math.acos(Math.min(1, Math.max(-1, cosine))) * 180) / Math.PI;
};
const UP: Spot = [0, 1, 0];
const DOWN: Spot = [0, -1, 0];

/**
 * The middle and the upper edge (95 %) of right reps, from the lab. Only what separates right from wrong reps is here: a
 * bend at the start of a rep and the tilt of a forearm are read too roughly to give as a reason.
 */
const USUAL: Record<MoveId, Partial<Record<Reason, readonly [number, number]>>> = {
  squat: { chest_drops: [30, 47], partial_depth: [0.15, 0.48], feet_apart: [0.13, 0.4] },
  curl: { partial_top: [92, 117], elbow_drifts: [28, 51], torso_swings: [5, 13] },
  press: { partial_top: [-0.8, -0.69], uneven_arms: [0.04, 0.15], leans_back: [5, 12] },
};

/** Measured on the body itself, larger is worse. The networks never learned what a refused movement lacks. */
export function measure(move: MoveId, { steps }: Features): Partial<Record<Reason, number>> {
  const at = (joint: number, channel: number, k: number) => steps[(joint * 5 + channel) * STEPS + k];
  const spot = (joint: number, k: number): Spot => [at(joint, 0, k), at(joint, 1, k), at(joint, 2, k)];
  const middle = (left: number, k: number): Spot => {
    const [a, b] = [spot(left, k), spot(left + 1, k)];
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  };
  const trunk = (k: number) => minus(middle(AT.shoulder, k), middle(AT.hip, k));
  if (move === "squat") {
    const thigh = minus(middle(AT.hip, TURN), middle(AT.knee, TURN));
    const feet = minus(spot(AT.ankle, TURN), spot(AT.ankle + 1, TURN));
    return {
      chest_drops: angle(trunk(TURN), UP),
      partial_depth: thigh[1] / (size(thigh) || 1),
      feet_apart: Math.max(Math.abs(feet[1]), Math.abs(feet[2])),
    };
  }
  if (move === "curl") {
    const bend = spot(AT.elbow, TURN);
    return {
      partial_top: angle(minus(spot(AT.shoulder, TURN), bend), minus(spot(AT.wrist, TURN), bend)),
      elbow_drifts: angle(minus(spot(AT.elbow, TURN), spot(AT.shoulder, TURN)), DOWN),
      torso_swings: angle(trunk(START), trunk(TURN)),
    };
  }
  const height = (side: 0 | 1, k: number) => spot(AT.wrist + side, k)[1] - spot(AT.shoulder + side, k)[1];
  return {
    partial_top: -(height(0, TURN) + height(1, TURN)) / 2,
    uneven_arms: Math.abs(height(0, TURN) - height(1, TURN)),
    leans_back: angle(trunk(TURN), UP),
  };
}

/** What a refused movement is farthest from: the one thing to change so that it counts. */
export function reasonFor(move: MoveId, features: Features): Reason {
  const values = measure(move, features);
  const far = (Object.keys(values) as Reason[])
    .map((id) => {
      const [middle, edge] = USUAL[move][id]!;
      return { id, by: (values[id]! - edge) / (edge - middle) };
    })
    .sort((a, b) => b.by - a.by)[0];
  return far.by > 0 ? far.id : "wrong_path";
}
