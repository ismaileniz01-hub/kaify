import type { Frame, Point } from "@/lib/form-coach/frame";
import { L } from "./body";
import { feetRise, heelRise, trunkUp } from "./features";
import { FAULTS, RULES, type FaultId, type Limb, type MoveId } from "./moves";
import { createNet, type Weights } from "./net";
import { isShown, reasonFor, type Reason } from "./reasons";
import { createWatcher, type Attempt } from "./watch";

/** From where the phone sees the person. */
export type Side = "front" | "diagonal" | "side" | "behind";
/** A trained movement: its networks, and from which value on each mistake is told, for every side of the person. */
export type Model = {
  move: MoveId;
  nets: Weights[];
  /** Below this it was another movement. */
  gate: number;
  limits: Record<Side, Partial<Record<FaultId, number>>>;
  /** Mistakes that the camera cannot tell from a good rep when it stands there. */
  blind: Record<Side, FaultId[]>;
  /** Mistakes that are told when they are seen, but are missed too often from there to rely on it. */
  weak: Record<Side, FaultId[]>;
};

/**
 * What is said about one rep. Every rep gets an answer: good, one mistake, another movement, or that it could not be
 * seen. A rep that was not judged is never called good.
 */
export type Verdict = {
  t: number;
  kind: "good" | "fault" | "other" | "unseen";
  /** The clearest mistake first. */
  faults: FaultId[];
  /** Why it was not counted, when it was taken for another movement. */
  reason: Reason | null;
  /** How far the worst mistake is from its limit: below 0 none was told, the lowest is the best rep. */
  worst: number;
  limb: Limb;
  /** Largest progress of the rep, 1 is a complete one. */
  reach: number;
  seconds: number;
  frames: Frame[];
};

const SIDES: ReadonlyArray<readonly [number, Side]> = [[30, "front"], [65, "diagonal"], [110, "side"], [181, "behind"]];
export const sideOf = (sin: number, cos: number): Side => {
  const degrees = Math.abs((Math.atan2(sin, cos) * 180) / Math.PI);
  return SIDES.find(([most]) => degrees < most)![1];
};

/** Real feet look different from those of the lab, so a lifted heel must also be measured, not only suspected. */
const HEEL_RISE = 0.02;
/** The same for feet that leave the floor in a sit-up: seen from an angle, feet far away look higher. */
const FEET_RISE = 0.1;

/** A finished arm waits this long for the other one, or longer while the other is still on its way. */
const TOGETHER_MS = 450;
const LONGEST_WAIT_MS = 1_500;
/** Two arms that share this much of the shorter swing did one rep. In turns they share almost nothing. */
const SHARED = 0.5;
const startOf = ({ t, seconds }: Verdict) => t - seconds * 1000;
const isOneRep = (a: Verdict, b: Verdict) =>
  a.limb !== b.limb && Math.min(a.t, b.t) - Math.max(startOf(a), startOf(b)) > SHARED * Math.min(a.seconds, b.seconds) * 1000;
/** Joints less sure than this in half of the rep were guessed. */
const SURE = 0.5;

/** The model also guesses joints that are above or below the picture, and is sure of them. */
const isSeen = ({ y, v }: Point) => v >= SURE && y > 0 && y < 1;

function wasSeen(needed: readonly number[], limb: Limb, frames: Frame[]): boolean {
  const offsets = limb === "both" ? [0, 1] : limb === "left" ? [0] : [1];
  // From the side the far half of the body is hidden, so one half is enough for a movement of both.
  return offsets.some((offset) => needed.every((i) => frames.filter(({ points }) => isSeen(points[i + offset])).length >= frames.length / 2));
}

export function createJudge(model: Model) {
  const { move } = model;
  const watcher = createWatcher(move);
  const nets = model.nets.map(createNet);
  let waiting: Verdict[] = [];
  let side: Side | null = null;

  const judge = ({ limb, swing, features, build }: Attempt): Verdict => {
    const frames = watcher.frames().filter(({ t }) => t >= swing.from && t <= swing.to);
    const base = { t: swing.to, limb, reach: swing.high, seconds: (swing.to - swing.from) / 1000, frames, faults: [], reason: null, worst: 0 };
    if (frames.length < 5 || !wasSeen(RULES[move].needed, limb, frames)) return { ...base, kind: "unseen" };
    // The networks never saw everybody who sits and presses, but lying down can simply be measured.
    if (trunkUp(features) > (RULES[move].flat ?? Infinity)) return { ...base, kind: "other", reason: "not_lying" };
    const results = nets.map((net) => net(features));
    const [isThis, ...shares] = results[0].map((_, i) => results.reduce((sum, one) => sum + one[i], 0) / results.length);
    if (isThis < model.gate) return { ...base, kind: "other", reason: reasonFor(move, features) };
    const seenFrom = sideOf(build.sin, build.cos);
    const [blind, limits] = [model.blind[seenFrom], model.limits[seenFrom]];
    const canSeeHeels = wasSeen([L.heel, L.toe], limb, frames);
    const found = FAULTS[move]
      .map((id, i) => ({ id, over: shares[i] - (limits[id] ?? 1) }))
      .filter(({ id }) => !blind.includes(id))
      .filter(({ id }) => id !== "heels_lift" || (canSeeHeels && heelRise(features) > HEEL_RISE))
      .filter(({ id }) => id !== "feet_lift" || feetRise(features) > FEET_RISE)
      .filter(({ id, over }) => over <= 0 || isShown(move, id, features))
      .sort((a, b) => b.over - a.over);
    const faults = found.filter(({ over }) => over > 0).map(({ id }) => id);
    return { ...base, kind: faults.length > 0 ? "fault" : "good", faults, worst: found[0]?.over ?? 0 };
  };

  /** Two arms that worked at the same time did one rep; the worse one speaks for both. */
  const merge = (a: Verdict, b: Verdict): Verdict => {
    // An arm behind the body says nothing: the one that was seen decides.
    const order = { fault: 0, good: 1, other: 2, unseen: 3 } as const;
    const [main, second] = order[a.kind] <= order[b.kind] ? [a, b] : [b, a];
    return { ...main, limb: "both", faults: [...new Set([...main.faults, ...second.faults])], worst: Math.max(a.worst, b.worst), t: Math.max(a.t, b.t) };
  };

  return {
    /** Returns the reps that are over and judged. */
    push(raw: Frame): Verdict[] {
      for (const attempt of watcher.push(raw)) {
        side = sideOf(attempt.build.sin, attempt.build.cos);
        const verdict = judge(attempt);
        const pair = waiting.findIndex((one) => one.limb !== "both" && isOneRep(one, verdict));
        if (pair >= 0) waiting[pair] = merge(waiting[pair], verdict);
        else waiting.push(verdict);
      }
      const isAwaited = (one: Verdict) =>
        raw.t - one.t < TOGETHER_MS || (raw.t - one.t < LONGEST_WAIT_MS && watcher.since().some((from) => from < one.t - SHARED * one.seconds * 1000));
      const done = waiting.filter((one) => RULES[move].limbs.length === 1 || one.limb === "both" || !isAwaited(one));
      waiting = waiting.filter((one) => !done.includes(one));
      return done;
    },
    /** The rest, when the set ends. */
    flush: (): Verdict[] => waiting.splice(0),
    progress: watcher.progress,
    isMoving: watcher.running,
    lose: watcher.lose,
    side: () => side,
    pose: () => watcher.frames().at(-1) ?? null,
  };
}
