import type { Frame, Point } from "@/lib/form-coach/frame";
import { L, midOf } from "./body";
import type { Notes } from "./coach";
import { armsForward, feetRise, heelRise, hipsLead, trunkUp, type Features } from "./features";
import { createHalves } from "./halves";
import { armsStraight } from "./measures";
import { EXTRAS, FAULTS, RULES, type FaultId, type Limb, type MoveId } from "./moves";
import { createNet, type Weights } from "./net";
import { checkJoints } from "./joints";
import { isShown, reasonFor, type Reason } from "./reasons";
import type { Swing } from "./swings";
import { dropOf } from "./tempo";
import { createWatcher, type Attempt } from "./watch";

/** From where the phone sees the person. */
export type Side = "front" | "diagonal" | "side" | "behind";
/** Exactly in front of somebody some movements look different from a step beside that spot; their models know both. */
export type View = Side | "ahead";
export type Views<T> = Record<Side, T> & { ahead?: T };
/** A trained movement: its networks, and from which value on each mistake is told, for every side of the person. */
export type Model = {
  move: MoveId;
  nets: Weights[];
  /** The networks that know the mistakes of `EXTRAS`. */
  more?: Weights[];
  /** Below this it was another movement. */
  gate: number;
  limits: Views<Partial<Record<FaultId, number>>>;
  /** Mistakes that the camera cannot tell from a good rep when it stands there. */
  blind: Views<FaultId[]>;
  /** Mistakes that are told when they are seen, but are missed too often from there to rely on it. */
  weak: Views<FaultId[]>;
  /** From which size on a small mistake gets a word, although the rep stays right. */
  notes: Notes;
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
  /** How large each mistake looks, 0 is none. Only those that can be told from this side. */
  sizes: Partial<Record<FaultId, number>>;
  /** A small thing to change in a right rep, as a coach would say it. */
  small: FaultId | null;
  /** A joint a little outside of its normal range: worth a word. */
  joint: FaultId | null;
  /** What was said before is gone in this rep. */
  isFixed: boolean;
  /** Given up long before the turn: not counted, but the person hears why. */
  isHalf: boolean;
  /** How sure it is that this was the movement at all, 1 is certain. */
  sure: number;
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

/** Up to here the phone stands exactly in front. */
const AHEAD = 9;
export const viewOf = (model: Pick<Model, "limits">, sin: number, cos: number): View =>
  model.limits.ahead && Math.abs((Math.atan2(sin, cos) * 180) / Math.PI) < AHEAD ? "ahead" : sideOf(sin, cos);

/** An arm that was measured to be this straight is hardly bent any more: with every degree the network must be surer. */
const STRAIGHT = 158;
const SURER = 0.05;
/** A slow phone that takes fewer pictures of a rep misses the moment in which the arms are straight: then nothing is said about them. */
const FEWEST_FRAMES = 10;
/** What is left of the suspicion that somebody on their hands does not straighten the arms, after looking at the arms themselves. */
export const bentArms = (share: number, frames: number, degrees: number) =>
  frames < FEWEST_FRAMES ? 0 : Math.max(0, share - SURER * Math.max(0, degrees - STRAIGHT));

/** Real feet look different from those of the lab, so a lifted heel must also be measured, not only suspected. */
const HEEL_RISE = 0.02;
/** Measured this much it may be a slight lift: worth a word, not a mistake. */
const SLIGHT_HEEL_RISE = 0.006;
/** The same for feet that leave the floor in a sit-up: seen from an angle, feet far away look higher. */
const FEET_RISE = 0.1;
/**
 * Later mistakes that must be measured as well. A fast way up alone looks to the network as if the hips came first, and
 * arms a little in front of the body are healthy for the shoulder.
 */
const MEASURED: Partial<Record<MoveId, Partial<Record<FaultId, readonly [of: (features: Features) => number, least: number]>>>> = {
  squat: { hips_first: [hipsLead, 0.036] },
  raise: { arms_forward: [armsForward, 31] },
};
const isMeasured = (move: MoveId, fault: FaultId, features: Features) => {
  const [of, least] = MEASURED[move]?.[fault] ?? [];
  return !of || of(features) > least!;
};

/** A finished arm waits this long for the other one, or longer while the other is still on its way. */
const TOGETHER_MS = 450;
const LONGEST_WAIT_MS = 1_500;
/** Two arms that share this much of the shorter swing did one rep. In turns they share almost nothing. */
const SHARED = 0.5;
const startOf = ({ t, seconds }: Verdict) => t - seconds * 1000;
const isOneRep = (a: Verdict, b: Verdict) =>
  a.limb !== b.limb && Math.min(a.t, b.t) - Math.max(startOf(a), startOf(b)) > SHARED * Math.min(a.seconds, b.seconds) * 1000;
/** A refused movement that got less far than this was too small to tell what it was. */
const HALF = 0.45;
/** How far over its limit a mistake of the joints counts when the worst rep of a set is looked for. */
const JOINT_OVER = 0.5;
/** Half a movement looks like many others: below this a rep that stands at its top is judged when its way back was seen. */
const SURE_AT_TOP = 0.9;
/** Joints less sure than this in half of the rep were guessed. */
const SURE = 0.5;

/** The model also guesses joints that are above or below the picture, and is sure of them. */
const isSeen = ({ y, v }: Point, sure: number) => v >= sure && y > 0 && y < 1;

function wasSeen(needed: readonly number[], limb: Limb, frames: Frame[], sure = SURE): boolean {
  const offsets = limb === "both" ? [0, 1] : limb === "left" ? [0] : [1];
  // From the side the far half of the body is hidden, so one half is enough for a movement of both.
  return offsets.some((offset) => needed.every((i) => frames.filter(({ points }) => isSeen(points[i + offset], sure)).length >= frames.length / 2));
}

/** A gap this long that is also nearly twice the usual time between pictures: one was lost, not just late. */
const LOST_PICTURE_MS = 120;
const LOST_PICTURE_TIMES = 1.8;

/** Did the camera lose the person for a moment in this rep? */
export function wasLost(frames: ReadonlyArray<{ t: number }>): boolean {
  const gaps = frames.slice(1).map(({ t }, i) => t - frames[i].t).sort((a, b) => a - b);
  if (gaps.length === 0) return false;
  return gaps[gaps.length - 1] >= Math.max(LOST_PICTURE_MS, LOST_PICTURE_TIMES * gaps[Math.floor(gaps.length / 2)]);
}

/** Between hands and feet the trunk rises towards the head by this share of its length. Whoever gets up after the set leaves this range. */
const PROPPED = [0, 0.75] as const;

/** Is the body still between hands and feet? Getting up moves the arms too, but it is no half push-up. */
function isPropped(frames: Frame[]): boolean {
  const rises = frames.map(({ world }) => {
    const [top, end] = [midOf(world, L.shoulder), midOf(world, L.hip)];
    return (top.y - end.y) / (Math.hypot(top.x - end.x, top.y - end.y, top.z - end.z) || 1);
  }).sort((a, b) => a - b);
  const middle = rises[rises.length >> 1] ?? 0;
  return middle >= PROPPED[0] && middle <= PROPPED[1];
}

const larger = (a: Verdict["sizes"], b: Verdict["sizes"]): Verdict["sizes"] =>
  Object.fromEntries(([...new Set([...Object.keys(a), ...Object.keys(b)])] as FaultId[]).map((id) => [id, Math.max(a[id] ?? 0, b[id] ?? 0)]));

/** What several networks say on average. */
function agree(nets: Array<ReturnType<typeof createNet>>, features: Features): number[] {
  const results = nets.map((net) => net(features));
  return results[0].map((_, i) => results.reduce((sum, one) => sum + one[i], 0) / results.length);
}

export function createJudge(model: Model) {
  const { move } = model;
  const watcher = createWatcher(move);
  const nets = model.nets.map(createNet);
  const more = (model.more ?? []).map(createNet);
  const extras: readonly FaultId[] = more.length > 0 ? (EXTRAS as Partial<Record<MoveId, readonly FaultId[]>>)[move] ?? [] : [];
  const known = [...FAULTS[move], ...extras];
  // Two arms that take turns rest in between, and the one at rest moves a little.
  const halves = RULES[move].limbs.length === 1 ? createHalves(RULES[move]) : null;
  const tooSmall = FAULTS[move].find((id) => id.startsWith("partial_")) ?? null;
  let waiting: Verdict[] = [];
  /** Not told for sure while the person still stands at the top: the way back decides. */
  let doubted: Verdict | null = null;
  let side: View | null = null;

  const blank = (limb: Limb, swing: Swing) => {
    const frames = during(swing);
    return { t: swing.to, limb, reach: swing.high, seconds: (swing.to - swing.from) / 1000, frames, faults: [], reason: null, worst: 0, sizes: {}, small: null, joint: null, isFixed: false, isHalf: false, sure: 1 };
  };
  const during = (swing: Swing) => watcher.frames().filter(({ t }) => t >= swing.from && t <= swing.to);
  const canBeHalf = (swing: Swing) => !RULES[move].propped || isPropped(during(swing));
  const half = (limb: Limb, swing: Swing): Verdict => ({ ...blank(limb, swing), kind: "other", reason: tooSmall, isHalf: true });

  const judge = ({ limb, swing, features, build }: Attempt): Verdict => {
    const base = blank(limb, swing);
    const { frames } = base;
    if (frames.length < 5 || !wasSeen(RULES[move].needed, limb, frames, RULES[move].sure)) return { ...base, kind: "unseen" };
    // The networks never saw everybody who sits and presses, but lying down can simply be measured.
    if (trunkUp(features) > (RULES[move].flat ?? Infinity)) return { ...base, kind: "other", reason: "not_lying" };
    if (trunkUp(features) < (RULES[move].tall ?? -Infinity)) return { ...base, kind: "other", reason: "not_tall" };
    const [isThis, ...read] = agree(nets, features);
    // After a lost picture the body is found anew and may look bent for a moment: that is no mistake of the person.
    if (isThis < model.gate && wasLost(frames)) return { ...base, kind: "unseen" };
    const seenFrom = viewOf(model, build.sin, build.cos);
    const joints = checkJoints(move, features, seenFrom);
    if (isThis < model.gate) return { ...base, kind: "other", reason: joints.wrong[0] ?? reasonFor(move, features) };
    const [blind, limits] = [model.blind[seenFrom] ?? [], model.limits[seenFrom] ?? {}];
    const shares = read.map((share, i) => (RULES[move].propped && FAULTS[move][i] === "no_lockout" ? bentArms(share, frames.length, armsStraight(features.steps)) : share));
    // The first output only says that it is this movement, which is known by now.
    const added = extras.length > 0 ? agree(more, features).slice(1) : [];
    extras.forEach((id, i) => shares.push(id === "drops_fast" ? dropOf(move, swing, frames.length) : added[i]));
    // Knees that stay bent at the top bring the heels up a little in the picture: the knees are the reason to name.
    const staysLow = (shares[known.indexOf("not_upright")] ?? 0) > (model.notes?.[seenFrom]?.not_upright?.once ?? 1);
    const canSeeHeels = !staysLow && wasSeen([L.heel, L.toe], limb, frames);
    const found = known
      .map((id, i) => ({ id, share: shares[i], over: shares[i] - (limits[id] ?? 1) }))
      .filter(({ id }) => !blind.includes(id))
      .filter(({ id }) => id !== "heels_lift" || (canSeeHeels && heelRise(features) > SLIGHT_HEEL_RISE))
      .map((one) => (one.id === "heels_lift" && heelRise(features) <= HEEL_RISE ? { ...one, over: Math.min(one.over, 0) } : one))
      .filter(({ id }) => id !== "feet_lift" || feetRise(features) > FEET_RISE)
      .filter(({ id }) => isMeasured(move, id, features))
      .filter(({ id, over }) => over <= 0 || isShown(move, id, features))
      .sort((a, b) => b.over - a.over);
    // A joint that was measured far off is surer than any suspicion.
    const faults = [...new Set([...joints.wrong, ...found.filter(({ over }) => over > 0).map(({ id }) => id)])];
    return { ...base, sure: isThis, kind: faults.length > 0 ? "fault" : "good", faults, joint: joints.word, worst: Math.max(found[0]?.over ?? 0, joints.wrong.length > 0 ? JOINT_OVER : -1), sizes: Object.fromEntries(found.map(({ id, share }) => [id, share])) };
  };

  /** Two arms that worked at the same time did one rep; the worse one speaks for both. */
  const merge = (a: Verdict, b: Verdict): Verdict => {
    // An arm behind the body says nothing: the one that was seen decides.
    const order = { fault: 0, good: 1, other: 2, unseen: 3 } as const;
    const [main, second] = order[a.kind] <= order[b.kind] ? [a, b] : [b, a];
    return { ...main, limb: "both", faults: [...new Set([...main.faults, ...second.faults])], joint: main.joint ?? second.joint, sizes: larger(a.sizes, b.sizes), worst: Math.max(a.worst, b.worst), t: Math.max(a.t, b.t) };
  };

  const take = (attempt: Attempt, isEnd = false) => {
    side = viewOf(model, attempt.build.sin, attempt.build.cos);
    let verdict = judge(attempt);
    // It was this movement up to the top: a strange way down, like letting go of the weight, does not undo the rep.
    if (doubted && doubted.kind !== "other" && verdict.kind === "other" && startOf(verdict) < doubted.t) verdict = doubted;
    doubted = null;
    if (attempt.swing.isHeld && !isEnd && (verdict.kind === "other" || verdict.sure < SURE_AT_TOP)) {
      doubted = verdict;
      watcher.seeWayBack(attempt.limb);
      return;
    }
    if (verdict.kind === "good" || verdict.kind === "fault") halves?.rep(attempt.swing);
    else if (verdict.kind === "other" && tooSmall && attempt.swing.high < HALF && canBeHalf(attempt.swing) && halves?.fits(attempt.swing)) verdict = half(attempt.limb, attempt.swing);
    const pair = waiting.findIndex((one) => one.limb !== "both" && isOneRep(one, verdict));
    if (pair >= 0) waiting[pair] = merge(waiting[pair], verdict);
    else waiting.push(verdict);
  };

  return {
    /** Returns the reps that are over and judged. */
    push(raw: Frame): Verdict[] {
      watcher.push(raw).forEach((attempt) => take(attempt));
      if (doubted && !watcher.running()) {
        // It never went back as a whole: what was seen has to do.
        waiting.push(doubted);
        doubted = null;
      }
      const now = watcher.frames().at(-1);
      const progress = watcher.progress().both;
      if (halves && tooSmall && now && progress !== undefined) {
        const swing = halves.push(now.t, progress, watcher.isRep());
        if (swing && !waiting.some(({ t }) => t > swing.from) && canBeHalf(swing) && wasSeen(RULES[move].needed, "both", during(swing))) waiting.push(half("both", swing));
      }
      const isAwaited = (one: Verdict) =>
        raw.t - one.t < TOGETHER_MS || (raw.t - one.t < LONGEST_WAIT_MS && watcher.since().some((from) => from < one.t - SHARED * one.seconds * 1000));
      const done = waiting.filter((one) => RULES[move].limbs.length === 1 || one.limb === "both" || !isAwaited(one));
      waiting = waiting.filter((one) => !done.includes(one));
      return done;
    },
    /** The rest, when the set ends. */
    flush(): Verdict[] {
      watcher.end().forEach((attempt) => take(attempt, true));
      if (doubted) waiting.push(doubted);
      doubted = null;
      return waiting.splice(0);
    },
    progress: watcher.progress,
    isMoving: watcher.running,
    lose() {
      watcher.lose();
      halves?.lose();
    },
    side: () => side,
    pose: () => watcher.frames().at(-1) ?? null,
  };
}
