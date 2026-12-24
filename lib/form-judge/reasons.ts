import { STEPS, type Features } from "./features";
import type { FaultId, MoveId } from "./moves";

/** Why a movement was not counted. The last four are no mistake of a rep but keep it from being one. */
export type Reason = FaultId | "feet_apart" | "feet_together" | "not_lying" | "wrong_path";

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
  pushup: { partial_depth: [99, 131], hips_sag: [-0.03, 0.05], hips_high: [0.03, 0.14] },
  rdl: { partial_depth: [-73, -54], knees_bend: [-152, -118] },
  lunge: { feet_together: [-1.49, -0.88], chest_drops: [13, 26] },
  row: { too_upright: [-52, -32], torso_rises: [8, 20] },
  raise: { above_shoulder: [-0.18, 0.01], partial_top: [0.18, 0.39], torso_swings: [4, 11] },
  lat: { partial_pull: [0.05, 0.27], torso_swings: [6, 14] },
  bench: { partial_depth: [70, 100], no_lockout: [-155, -120] },
  bridge: { partial_top: [-165, -140] },
  thrust: { partial_top: [-165, -140] },
  pullup: { partial_pull: [0.02, 0.27], torso_swings: [6, 14] },
  pushdown: { no_lockout: [-160, -140], torso_swings: [4, 11] },
  deadlift: { hips_not_open: [5, 15], too_upright: [-55, -35] },
  frontraise: { above_shoulder: [-0.1, 0.1], partial_top: [0.1, 0.35], torso_swings: [4, 11] },
  upright: { partial_pull: [0.2, 0.4], too_high: [-0.2, 0], torso_swings: [4, 11] },
  situp: { partial_top: [15, 35], no_full_stretch: [-85, -70] },
  ohext: { partial_depth: [70, 100], no_lockout: [-160, -140] },
  legraise: { partial_top: [-80, -60], knees_bend: [-165, -140] },
  hangraise: { partial_top: [-90, -70], torso_swings: [6, 16] },
  sidelunge: { feet_together: [-1.8, -1.2], chest_drops: [30, 48] },
  fly: { partial_top: [0.4, 1], elbow_bends: [-155, -125], torso_swings: [4, 11] },
  legext: { partial_top: [-165, -145], torso_swings: [4, 11] },
  legcurl: { partial_top: [90, 115], torso_swings: [4, 11] },
  legpress: { partial_depth: [90, 115] },
  abduct: { partial_top: [-1.3, -0.9], torso_swings: [4, 11] },
  seatrow: { partial_pull: [0.6, 0.8], torso_swings: [6, 16] },
  invrow: { partial_pull: [0.6, 0.8], hips_sag: [-170, -155] },
  chestpress: { partial_top: [-155, -135], torso_swings: [4, 11] },
  dips: { partial_depth: [90, 115], no_lockout: [-155, -135] },
  trikick: { no_lockout: [-155, -135] },
  skull: { partial_depth: [80, 105], no_lockout: [-155, -135] },
  reardelt: { partial_top: [-2.2, -1.7], torso_rises: [4, 12] },
  preacher: { partial_top: [80, 110], elbow_drifts: [60, 85] },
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
  const lean = (k: number) => angle(trunk(k), UP);
  const both = (of: (side: 0 | 1) => number) => (of(0) + of(1)) / 2;
  /** How straight a joint is between two others, 180 is a line. */
  const straight = (a: number, b: number, c: number, k: number) =>
    both((side) => angle(minus(spot(a + side, k), spot(b + side, k)), minus(spot(c + side, k), spot(b + side, k))));
  const elbow = (k: number) => straight(AT.shoulder, AT.elbow, AT.wrist, k);
  const reach = (k: number) => both((side) => size(minus(spot(AT.wrist + side, k), spot(AT.shoulder + side, k))));
  const above = (joint: number, side: 0 | 1, k: number) => spot(joint + side, k)[1] - spot(AT.shoulder + side, k)[1];
  const hands = (k: number) => both((side) => above(AT.wrist, side, k));
  const uneven = (k: number) => Math.abs(above(AT.wrist, 0, k) - above(AT.wrist, 1, k));
  const swing = () => angle(trunk(START), trunk(TURN));
  /** How far the thighs are turned from hanging down, 90 is level. */
  const thighs = (k: number) => both((side) => angle(minus(spot(AT.knee + side, k), spot(AT.hip + side, k)), DOWN));

  switch (move) {
    case "squat": {
      const thigh = minus(middle(AT.hip, TURN), middle(AT.knee, TURN));
      const feet = minus(spot(AT.ankle, TURN), spot(AT.ankle + 1, TURN));
      return {
        chest_drops: lean(TURN),
        partial_depth: thigh[1] / (size(thigh) || 1),
        feet_apart: Math.max(Math.abs(feet[1]), Math.abs(feet[2])),
      };
    }
    case "curl": {
      const bend = spot(AT.elbow, TURN);
      return {
        partial_top: angle(minus(spot(AT.shoulder, TURN), bend), minus(spot(AT.wrist, TURN), bend)),
        elbow_drifts: angle(minus(bend, spot(AT.shoulder, TURN)), DOWN),
        torso_swings: swing(),
      };
    }
    case "press":
      return { partial_top: -hands(TURN), uneven_arms: uneven(TURN), leans_back: lean(TURN) };
    case "pushup": {
      // How far the hips are below the line from the shoulders to the knees.
      const [shoulder, hip, knee] = [AT.shoulder, AT.hip, AT.knee].map((joint) => middle(joint, TURN));
      const flat = Math.hypot(knee[0] - shoulder[0], knee[2] - shoulder[2]) || 1;
      const share = Math.hypot(hip[0] - shoulder[0], hip[2] - shoulder[2]) / flat;
      const below = shoulder[1] + (knee[1] - shoulder[1]) * share - hip[1];
      return { partial_depth: elbow(TURN), hips_sag: below, hips_high: -below };
    }
    case "rdl":
      return { partial_depth: -lean(TURN), knees_bend: -straight(AT.hip, AT.knee, AT.ankle, TURN) };
    case "lunge": {
      const feet = minus(spot(AT.ankle, TURN), spot(AT.ankle + 1, TURN));
      return { feet_together: -Math.hypot(feet[1], feet[2]), chest_drops: lean(TURN) };
    }
    case "row":
      return { too_upright: -lean(START), torso_rises: lean(START) - lean(TURN) };
    case "raise":
      return { above_shoulder: hands(TURN), partial_top: -hands(TURN), torso_swings: swing() };
    case "lat":
    case "pullup":
      return { partial_pull: hands(TURN), torso_swings: swing() };
    case "bench":
      return { partial_depth: elbow(TURN), no_lockout: -elbow(START) };
    case "bridge":
    case "thrust":
      return { partial_top: -straight(AT.shoulder, AT.hip, AT.knee, TURN) };
    case "pushdown":
      return { no_lockout: -elbow(TURN), torso_swings: swing() };
    case "deadlift":
      return { hips_not_open: lean(TURN), too_upright: -lean(START) };
    case "frontraise": {
      // Only the arm that went up tells how high it was.
      const top = Math.max(above(AT.wrist, 0, TURN), above(AT.wrist, 1, TURN));
      return { above_shoulder: top, partial_top: -top, torso_swings: swing() };
    }
    case "upright":
      return { partial_pull: -hands(TURN), too_high: hands(TURN), torso_swings: swing() };
    case "situp":
      return { partial_top: lean(TURN), no_full_stretch: -lean(START) };
    case "ohext":
      return { partial_depth: elbow(TURN), no_lockout: -elbow(START) };
    case "legraise":
      // Lying down, the thighs start level and end above the hips.
      return { partial_top: -(thighs(TURN) - 90), knees_bend: -straight(AT.hip, AT.knee, AT.ankle, TURN) };
    case "hangraise":
      return { partial_top: -thighs(TURN), torso_swings: swing() };
    case "sidelunge": {
      const feet = minus(spot(AT.ankle, TURN), spot(AT.ankle + 1, TURN));
      return { feet_together: -Math.abs(feet[0]), chest_drops: lean(TURN) };
    }
    case "fly":
      return { partial_top: size(minus(spot(AT.wrist, TURN), spot(AT.wrist + 1, TURN))), elbow_bends: -elbow(START), torso_swings: swing() };
    case "legext":
      return { partial_top: -straight(AT.hip, AT.knee, AT.ankle, TURN), torso_swings: swing() };
    case "legcurl":
      return { partial_top: straight(AT.hip, AT.knee, AT.ankle, TURN), torso_swings: swing() };
    case "legpress":
      return { partial_depth: straight(AT.hip, AT.knee, AT.ankle, TURN) };
    case "abduct":
      return { partial_top: -size(minus(spot(AT.knee, TURN), spot(AT.knee + 1, TURN))), torso_swings: swing() };
    case "seatrow":
      return { partial_pull: reach(TURN), torso_swings: swing() };
    case "invrow":
      return { partial_pull: reach(TURN), hips_sag: -straight(AT.shoulder, AT.hip, AT.ankle, TURN) };
    case "chestpress":
      return { partial_top: -elbow(TURN), torso_swings: swing() };
    case "dips":
    case "skull":
      return { partial_depth: elbow(TURN), no_lockout: -elbow(START) };
    case "trikick":
      return { no_lockout: -elbow(TURN) };
    case "reardelt":
      return { partial_top: -size(minus(spot(AT.wrist, TURN), spot(AT.wrist + 1, TURN))), torso_rises: lean(START) - lean(TURN) };
    case "preacher": {
      const bend = spot(AT.elbow, TURN);
      return {
        partial_top: angle(minus(spot(AT.shoulder, TURN), bend), minus(spot(AT.wrist, TURN), bend)),
        elbow_drifts: angle(minus(bend, spot(AT.shoulder, TURN)), DOWN),
      };
    }
  }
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
