import { directionOf, type Frame, type Point } from "@/lib/form-coach/frame";
import { createCoach } from "./coach";
import { createJudge, type Model, type Verdict, type View } from "./judge";
import { L, midOf } from "./body";
import { STANCE, stanceOf } from "./joints";
import { bendOf, RULES, type FaultId, type MoveId } from "./moves";

export type Placement = "nobody" | "too_close" | "too_far" | "not_ready" | "good";
export type SessionState = {
  phase: "placing" | "running" | "ended";
  placement: Placement;
  /** 0-1: how much of the short wait for a good place is over. */
  ready: number;
  /** The judged reps in order. Another movement is not a rep. */
  reps: Verdict[];
  /** The last thing that was judged, and a number that goes up with each. */
  last: Verdict | null;
  told: number;
  isLost: boolean;
  /** Seen for a while, but not well enough to judge what comes next: `placement` says why. */
  isOff: boolean;
  /** 0 at the start of a rep, about 1 at its turn. */
  progress: number;
  side: View | null;
  /** How the feet stand before a squat: what to change, or that they are right now. Null when there is nothing to say. */
  stance: Stance | null;
};
export type Stance = "feet_wide" | "feet_narrow" | "right";

/** Standing in the picture this long is enough; nobody has to hold still. */
const READY_MS = 900;
const LOST_MS = 1_500;
/** A short gap is only a bad picture, after a longer one a new movement begins. */
const GAP_MS = 500;
/** After a rep, nothing for this long ends the set. */
const REST_MS = 14_000;
const GONE_MS = 7_000;
/** Somebody who trains leaves the picture for a moment now and then. */
const OFF_MS = 1_500;
/** Smaller movements than this are not worth a word. */
const WORTH = 0.45;

const SURE = 0.5;
const EDGE = 0.01;
/** Trunk length in picture heights. */
const SMALLEST = 0.09;
/** Whoever lies fills the width of a phone, not its height, and is still read well when smaller. */
const SMALLEST_LYING = 0.06;
/** Trunk length over shoulder width. */
const WIDE = 1.4;
/** From the nose to the ankles it is about this many trunk lengths. */
const TALL = 3;
/** The hands go up by about this many trunk lengths above the shoulders. */
const OVERHEAD = 1.05;

/** Feet that stay like this for so long were put there. */
const STANCE_MS = 700;
/** The word on a rep stays at least this long before the feet are spoken of. */
const VERDICT_MS = 1_800;
/** With knees as straight as this somebody stands. The height of the hips tells it only once the size of the person is known. */
const STANDING = 150;
/** Feet that were right may move by this much, in shoulder widths, before something is said again. */
const LOOSE = 0.08;
/** Turned further away than this the width of the feet cannot be told. */
const TURNED = 50;

/** Tells how the feet stand while somebody stands. Before the first rep it is stricter: then the feet are easily moved. */
function createStance() {
  let seen: Array<{ t: number; wide: number }> = [];
  let said: Stance | null = null;
  let wasFirst = true;
  return (frame: Frame, isFirst: boolean): Stance | null => {
    // What was said before the first rep is over with it.
    if (wasFirst && !isFirst) said = null;
    wasFirst = isFirst;
    const direction = directionOf(frame);
    const isStanding = Math.min(bendOf(frame.world, 0), bendOf(frame.world, 1)) > STANDING;
    if (!isStanding || direction === null || Math.abs(direction) > TURNED) {
      seen = [];
      // Whoever goes down has heard enough. Before the first rep it stays: nothing else is there to say.
      if (!isStanding && !(isFirst && said === "right")) said = null;
      return said;
    }
    seen = [...seen.filter(({ t }) => frame.t - t <= STANCE_MS), { t: frame.t, wide: stanceOf(frame) }];
    if (frame.t - seen[0].t < STANCE_MS * 0.8) return said;
    const wide = seen.map((one) => one.wide).sort((a, b) => a - b)[seen.length >> 1];
    const [least, most] = isFirst ? [STANCE.narrow, STANCE.wide] : [STANCE.narrowest, STANCE.widest];
    const loose = said === "right" ? LOOSE : 0;
    if (wide > most + loose) said = "feet_wide";
    else if (wide < least - loose) said = "feet_narrow";
    // Only feet that are clearly right again are called so.
    else if ((isFirst || said) && wide >= STANCE.narrow && wide <= STANCE.wide) said = "right";
    return said;
  };
}

/** Is everything in the picture that this movement needs? One half of the body is enough. */
export function placementOf(move: MoveId, frame: Frame | null, aspect: number): Placement {
  if (!frame) return "nobody";
  const { points } = frame;
  const isIn = ({ x, y }: Point) => x > EDGE && x < aspect - EDGE && y > EDGE && y < 1 - EDGE;
  const length = (a: number, b: number) => Math.hypot(points[a].x - points[b].x, points[a].y - points[b].y);
  // Bent over towards the camera the trunk looks short, but then the shoulders look wide.
  const trunk = Math.max(length(L.shoulder, L.hip), length(L.shoulder + 1, L.hip + 1), WIDE * length(L.shoulder, L.shoulder + 1));
  // Lying at an angle to the camera the trunk looks short from everywhere, but the legs or the whole body do not.
  const legs = [0, 1].flatMap((side) => [length(L.hip + side, L.knee + side), length(L.knee + side, L.ankle + side), length(0, L.ankle + side) / TALL]);
  if (Math.max(trunk, ...legs) < (RULES[move].flat === undefined ? SMALLEST : SMALLEST_LYING)) return "too_far";
  const { needed, shown = [], ready } = RULES[move];
  const halves = [0, 1].map((side) => [...needed, ...shown].map((i) => points[i + side]));
  if (!halves.some((half) => half.every(isIn))) return "too_close";
  if (move === "press" && Math.max(points[L.shoulder].y, points[L.shoulder + 1].y) + OVERHEAD * trunk > 1) return "too_close";
  // The model also guesses the legs of somebody who holds the phone. Guessed is not seen.
  if (!halves.some((half) => half.every(({ v }) => v >= SURE))) return [0, 1].some((side) => points[L.shoulder + side].v >= SURE) ? "too_close" : "nobody";
  return ready !== undefined && uprightOf(frame) > ready ? "not_ready" : "good";
}

/** How much of the trunk points up: 1 standing or sitting straight, 0 lying. */
function uprightOf({ world }: Frame): number {
  const [top, end] = [midOf(world, L.shoulder), midOf(world, L.hip)];
  return (top.y - end.y) / (Math.hypot(top.x - end.x, top.y - end.y, top.z - end.z) || 1);
}

/** One set from the first look to its end. Knows no camera and no screen. */
export function createSession(model: Model) {
  const judge = createJudge(model);
  const coach = createCoach(model.notes);
  let phase: SessionState["phase"] = "placing";
  let placement: Placement = "nobody";
  let goodSince: number | null = null;
  let badSince: number | null = null;
  let ready = 0;
  let seenAt = -Infinity;
  let isGap = true;
  let activeAt = 0;
  let told = 0;
  let last: Verdict | null = null;
  const readStance = model.move === "squat" ? createStance() : null;
  let stance: Stance | null = null;
  const reps: Verdict[] = [];
  const refused: Verdict[] = [];

  const take = (judged: Verdict) => {
    let verdict = judged;
    if (verdict.kind === "other") {
      if (phase !== "running" || (verdict.reach < WORTH && !verdict.isHalf)) return;
      refused.push(verdict);
    } else {
      // Whoever begins at once is not made to wait, but a movement nobody could see begins nothing.
      if (phase === "placing" && (verdict.kind === "unseen" || placement !== "good")) return;
      phase = "running";
      verdict = { ...judged, ...coach.push(judged, judge.side()) };
      reps.push(verdict);
    }
    activeAt = verdict.t;
    last = verdict;
    told += 1;
  };

  return {
    push(frame: Frame | null, t: number, aspect: number): SessionState {
      if (phase !== "ended") {
        if (frame) {
          seenAt = t;
          isGap = false;
          placement = placementOf(model.move, frame, aspect);
          judge.push(frame).forEach(take);
          if (judge.isMoving()) activeAt = t;
          const feet = readStance && placement === "good" ? readStance(frame, reps.length === 0) : null;
          stance = last && t - last.t < VERDICT_MS ? null : feet;
        } else if (t - seenAt > GAP_MS) {
          placement = "nobody";
          if (!isGap) judge.lose();
          isGap = true;
        }
        goodSince = placement === "good" ? (goodSince ?? t) : null;
        badSince = placement === "good" || judge.isMoving() ? null : (badSince ?? t);
        ready = goodSince === null ? 0 : Math.min(1, (t - goodSince) / READY_MS);
        if (phase === "placing" && ready === 1) {
          phase = "running";
          activeAt = t;
        }
        if (reps.length > 0 && (t - activeAt > REST_MS || t - seenAt > GONE_MS)) phase = "ended";
      }
      const values = Object.values(judge.progress());
      return {
        phase, placement, ready, last, told, reps: [...reps],
        isLost: phase === "running" && t - seenAt > LOST_MS,
        isOff: phase === "running" && badSince !== null && t - badSince > OFF_MS,
        progress: values.length > 0 ? Math.max(...values) : 0,
        side: judge.side(),
        stance,
      };
    },
    finish(): Verdict[] {
      judge.flush().forEach(take);
      phase = "ended";
      return [...reps];
    },
    /** What was done during the set but taken for another movement. */
    refused: (): Verdict[] => [...refused],
    pose: judge.pose,
  };
}
export type Session = ReturnType<typeof createSession>;

export type Summary = {
  reps: number;
  good: number;
  unseen: number;
  /** How often each mistake was made, the most frequent first. */
  faults: Array<{ id: FaultId; reps: number }>;
  /** The same for small things in reps that were right. */
  small: Array<{ id: FaultId; reps: number }>;
  best: Verdict | null;
  worst: Verdict | null;
};

export function summarize(reps: Verdict[]): Summary {
  const ranked = (ids: FaultId[]) => {
    const count = new Map<FaultId, number>();
    for (const id of ids) count.set(id, (count.get(id) ?? 0) + 1);
    return [...count].map(([id, times]) => ({ id, reps: times })).sort((a, b) => b.reps - a.reps);
  };
  const faults = ranked(reps.flatMap((rep) => rep.faults));
  const of = (kind: Verdict["kind"]) => reps.filter((rep) => rep.kind === kind);
  // The rep that shows the mistake the advice is about.
  const wrong = of("fault").filter((rep) => rep.faults[0] === faults[0]?.id);
  return {
    reps: reps.length,
    good: of("good").length,
    unseen: of("unseen").length,
    faults,
    small: ranked(reps.flatMap((rep) => rep.small ?? [])),
    best: of("good").sort((a, b) => a.worst - b.worst)[0] ?? null,
    worst: (wrong.length > 0 ? wrong : of("fault")).sort((a, b) => b.worst - a.worst)[0] ?? null,
  };
}
