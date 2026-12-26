import type { Frame } from "@/lib/form-coach/frame";
import { L } from "./body";
import { STEPS, type Features } from "./features";
import type { FaultId, MoveId } from "./moves";

/**
 * The angles of the joints themselves, beside what the networks say. The networks learned how right and wrong reps look;
 * a joint that is far outside of what any right rep showed is wrong whatever they say. The limits were set on reps of the
 * lab and checked on real people (docs/form-judge.md).
 */
export type JointView = "front" | "diagonal" | "side" | "behind" | "ahead";

/** Rows of the joints in the features, the left one of each pair. */
const AT = { shoulder: 3, elbow: 5, wrist: 7, hip: 9, knee: 11, ankle: 13 } as const;
type Joint = keyof typeof AT;
/** The rest before a rep, its turn and the rest after it. */
const [START, TURN, END] = [1, STEPS / 2 - 1, STEPS - 2];
const NARROWEST = 0.2;
const DEGREES = 180 / Math.PI;

type Body = ReturnType<typeof bodyOf>;
function bodyOf({ steps }: Features) {
  const at = (joint: Joint, side: 0 | 1, channel: number, k: number) => steps[((AT[joint] + side) * 5 + channel) * STEPS + k];
  const place = (joint: Joint, side: 0 | 1, k: number) => [0, 1, 2].map((channel) => at(joint, side, channel, k));
  const middle = (joint: Joint, k: number) => place(joint, 0, k).map((value, i) => (value + place(joint, 1, k)[i]) / 2);
  const between = (a: number[], b: number[]) => a.map((value, i) => value - b[i]);
  const angle = (a: number[], b: number[]) => {
    const cosine = a.reduce((sum, value, i) => sum + value * b[i], 0) / (Math.hypot(...a) * Math.hypot(...b) || 1);
    return Math.acos(Math.min(1, Math.max(-1, cosine))) * DEGREES;
  };
  const wide = (joint: Joint, k: number) => Math.abs(at(joint, 0, 3, k) - at(joint, 1, 3, k));
  const apart = (joint: Joint, k: number) => Math.hypot(...between(place(joint, 0, k), place(joint, 1, k)));
  return {
    /** The angle in joint `b`, 180 is straight: the mean of both sides. */
    bend: (a: Joint, b: Joint, c: Joint, k: number) =>
      ([0, 1] as const).reduce<number>((sum, side) => sum + angle(between(place(a, side, k), place(b, side, k)), between(place(c, side, k), place(b, side, k))), 0) / 2,
    /** How far the trunk is tilted: 0 upright, 90 lying. */
    lean: (k: number) => angle(between(middle("shoulder", k), middle("hip", k)), [0, 1, 0]),
    /** How far the thighs point up from the knees: 90 standing, 0 level, below 0 the hips are lower than the knees. */
    thighs: (k: number) => {
      const thigh = between(middle("hip", k), middle("knee", k));
      return Math.asin(thigh[1] / (Math.hypot(...thigh) || 1)) * DEGREES;
    },
    /** How high one joint is above another in the picture, in trunk lengths. */
    above: (a: Joint, b: Joint, k: number) => (at(a, 0, 4, k) + at(a, 1, 4, k) - at(b, 0, 4, k) - at(b, 1, 4, k)) / 2,
    /** Width between both feet or hands, in shoulder widths: in the picture, and in space. */
    width: (joint: Joint, k: number) => wide(joint, k) / Math.max(NARROWEST, wide("shoulder", k)),
    space: (joint: Joint, k: number) => apart(joint, k) / (apart("shoulder", k) || 1),
    /** From foot to foot in space, in trunk lengths. */
    step: (k: number) => apart("ankle", k),
  };
}

const middleOf = (values: number[]) => [...values].sort((a, b) => a - b)[values.length >> 1];
const stance = (body: Body) => middleOf([START, TURN, END].map((k) => body.width("ankle", k)));

type Limit = {
  fault: FaultId;
  /** Larger is further from the normal range. */
  of: (body: Body) => number;
  /** From here on the rep is wrong. */
  wrong: number;
  /** From here on it gets a word. */
  word?: number;
  /** A width points at the camera from the side and cannot be told there. */
  from?: readonly JointView[];
};
const FACING: readonly JointView[] = ["front", "ahead", "diagonal"];

/** Feet of a squat in widths of the shoulder joints. Real people who squat right stand between 0.9 and 1.5. */
export const STANCE = { narrowest: 0.6, narrow: 0.8, wide: 1.6, widest: 1.75 } as const;
/** The same width in a single picture of somebody who stands and faces the camera. */
export function stanceOf({ points }: Frame): number {
  const wide = (joint: number) => Math.abs(points[joint].x - points[joint + 1].x);
  return wide(L.ankle) / Math.max(0.01, wide(L.shoulder));
}

const LIMITS: Partial<Record<MoveId, readonly Limit[]>> = {
  squat: [
    // Two witnesses: how far the thighs point below level in space, and how little is left between hips and ankles in the
    // picture. The angle is only good to about 10 degrees, so a little too deep counts and gets a word.
    { fault: "too_deep", of: (b) => -b.thighs(TURN), wrong: 25, word: 12 },
    { fault: "too_deep", of: (b) => -b.above("hip", "ankle", TURN), wrong: -0.44, word: -0.496 },
    { fault: "feet_wide", of: stance, wrong: STANCE.widest, word: STANCE.wide, from: FACING },
    { fault: "feet_narrow", of: (b) => -stance(b), wrong: -STANCE.narrowest, word: -STANCE.narrow, from: FACING },
    { fault: "chest_drops", of: (b) => b.lean(TURN) - b.lean(START), wrong: 51 },
  ],
  sidelunge: [
    { fault: "too_deep", of: (b) => b.above("hip", "ankle", START) - b.above("hip", "ankle", TURN), wrong: 0.82, word: 0.77 },
    // The step, in trunk lengths: the shoulders turn away in the lunge and are no measure there.
    { fault: "feet_wide", of: (b) => b.step(TURN), wrong: 2.25, word: 2.15, from: FACING },
    { fault: "feet_narrow", of: (b) => -b.step(TURN), wrong: -1.3, word: -1.42, from: FACING },
  ],
  pushup: [
    { fault: "elbows_flare", of: (b) => b.bend("hip", "shoulder", "elbow", TURN), wrong: 99 },
  ],
  press: [
    { fault: "hands_wide", of: (b) => Math.min(b.space("wrist", START) / 2.85, b.space("wrist", TURN) / 2.4), wrong: 1, word: 0.98, from: FACING },
  ],
  curl: [{ fault: "elbows_flare", of: (b) => b.bend("hip", "shoulder", "elbow", START), wrong: 29 }],
  thrust: [
    { fault: "no_full_stretch", of: (b) => b.lean(END), wrong: 71 },
    { fault: "feet_near", of: (b) => -b.bend("hip", "knee", "ankle", END), wrong: -55 },
  ],
  bridge: [{ fault: "feet_near", of: (b) => -b.bend("hip", "knee", "ankle", END), wrong: -42 }],
};

export type JointReport = { wrong: FaultId[]; word: FaultId | null };

/** Which joints were outside of their normal range in this rep, the furthest first. */
export function checkJoints(move: MoveId, features: Features, view: JointView): JointReport {
  const body = bodyOf(features);
  const found = (LIMITS[move] ?? [])
    .filter(({ from }) => !from || from.includes(view))
    .map(({ fault, of, wrong, word = wrong }) => {
      const value = of(body);
      return { fault, isWrong: value > wrong, isWord: value > word, by: (value - wrong) / Math.abs(wrong) };
    })
    .sort((a, b) => b.by - a.by);
  const wrong = [...new Set(found.filter(({ isWrong }) => isWrong).map(({ fault }) => fault))];
  return { wrong, word: found.find(({ fault, isWord }) => isWord && !wrong.includes(fault))?.fault ?? null };
}

/** What can only be told from further in front. */
export const jointsHidden = (move: MoveId, view: JointView): FaultId[] =>
  (LIMITS[move] ?? []).filter(({ from }) => from && !from.includes(view)).map(({ fault }) => fault);
