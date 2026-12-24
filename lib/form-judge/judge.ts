import type { Frame } from "@/lib/form-coach/frame";
import { FAULTS, LIMBS, type FaultId, type Limb, type MoveId } from "./moves";
import { createNet, type Weights } from "./net";
import { createWatcher, type Attempt } from "./watch";

/** From where the phone sees the person. */
export type Side = "front" | "diagonal" | "side" | "behind";
/** A trained movement: its networks, and from which value on each mistake is told. */
export type Model = {
  move: MoveId;
  nets: Weights[];
  /** Below this it was another movement. */
  gate: number;
  limits: Partial<Record<FaultId, number>>;
  /** Mistakes that the camera cannot tell from a good rep when it stands there. */
  blind: Record<Side, FaultId[]>;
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

/** Both arms finish a rep within this time of each other. */
const TOGETHER_MS = 450;
/** Joints less sure than this in half of the rep were guessed. */
const SURE = 0.5;
const NEEDED: Record<MoveId, readonly number[]> = { squat: [11, 23, 25, 27], curl: [11, 13, 15, 23], press: [11, 13, 15, 23] };

function wasSeen(move: MoveId, limb: Limb, frames: Frame[]): boolean {
  const offsets = limb === "both" ? [0, 1] : limb === "left" ? [0] : [1];
  // From the side the far half of the body is hidden, so one half is enough for a movement of both.
  return offsets.some((offset) =>
    NEEDED[move].every((i) => frames.filter(({ points }) => points[i + offset].v >= SURE).length >= frames.length / 2),
  );
}

export function createJudge(model: Model) {
  const { move } = model;
  const watcher = createWatcher(move);
  const nets = model.nets.map(createNet);
  let waiting: Verdict[] = [];
  let side: Side | null = null;

  const judge = ({ limb, swing, features, build }: Attempt): Verdict => {
    const frames = watcher.frames().filter(({ t }) => t >= swing.from && t <= swing.to);
    const base = { t: swing.to, limb, reach: swing.high, seconds: (swing.to - swing.from) / 1000, frames, faults: [], worst: 0 };
    if (frames.length < 5 || !wasSeen(move, limb, frames)) return { ...base, kind: "unseen" };
    const results = nets.map((net) => net(features));
    const isThis = results.reduce((sum, [first]) => sum + first, 0) / results.length;
    // A mistake is told only when all networks see it: a wrong warning costs more trust than a missed one.
    const shares = FAULTS[move].map((_, i) => Math.min(...results.map((one) => one[i + 1])));
    if (isThis < model.gate) return { ...base, kind: "other" };
    const blind = model.blind[sideOf(build.sin, build.cos)];
    const found = FAULTS[move]
      .map((id, i) => ({ id, over: shares[i] - (model.limits[id] ?? 1) }))
      .filter(({ id }) => !blind.includes(id))
      .sort((a, b) => b.over - a.over);
    const faults = found.filter(({ over }) => over > 0).map(({ id }) => id);
    return { ...base, kind: faults.length > 0 ? "fault" : "good", faults, worst: found[0]?.over ?? 0 };
  };

  /** Two arms that worked at the same time did one rep; the worse one speaks for both. */
  const merge = (a: Verdict, b: Verdict): Verdict => {
    const order = { fault: 0, good: 1, unseen: 2, other: 3 } as const;
    const [main, second] = order[a.kind] <= order[b.kind] ? [a, b] : [b, a];
    return { ...main, limb: "both", faults: [...new Set([...main.faults, ...second.faults])], worst: Math.max(a.worst, b.worst), t: Math.max(a.t, b.t) };
  };

  return {
    /** Returns the reps that are over and judged. */
    push(raw: Frame): Verdict[] {
      for (const attempt of watcher.push(raw)) {
        side = sideOf(attempt.build.sin, attempt.build.cos);
        const verdict = judge(attempt);
        const pair = waiting.findIndex((one) => one.limb !== verdict.limb && verdict.t - one.t < TOGETHER_MS && verdict.t - verdict.seconds * 1000 < one.t);
        if (pair >= 0) waiting[pair] = merge(waiting[pair], verdict);
        else waiting.push(verdict);
      }
      const done = waiting.filter((one) => LIMBS[move].length === 1 || one.limb === "both" || raw.t - one.t >= TOGETHER_MS);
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
