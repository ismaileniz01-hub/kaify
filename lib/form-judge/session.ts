import type { Frame, Point } from "@/lib/form-coach/frame";
import { createJudge, type Model, type Side, type Verdict } from "./judge";
import { L } from "./body";
import type { FaultId, MoveId } from "./moves";

export type Placement = "nobody" | "too_close" | "too_far" | "good";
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
  /** Somebody does something else for a while already. */
  isOther: boolean;
  isLost: boolean;
  /** 0 at the start of a rep, about 1 at its turn. */
  progress: number;
  side: Side | null;
};

/** Standing in the picture this long is enough; nobody has to hold still. */
const READY_MS = 900;
const LOST_MS = 1_500;
/** A short gap is only a bad picture, after a longer one a new movement begins. */
const GAP_MS = 500;
/** After a rep, nothing for this long ends the set. */
const REST_MS = 14_000;
const GONE_MS = 7_000;
/** One wrong movement can be a step to the side, several in a row are another exercise. */
const OTHERS = 2;
/** Smaller movements than this are not worth a word. */
const WORTH = 0.45;

const NEEDED: Record<MoveId, readonly number[]> = {
  squat: [L.shoulder, L.hip, L.knee, L.ankle],
  curl: [L.shoulder, L.elbow, L.wrist, L.hip],
  press: [L.shoulder, L.elbow, L.wrist, L.hip],
};
const SURE = 0.5;
const EDGE = 0.01;
/** Trunk length in picture heights. */
const SMALLEST = 0.09;
/** The hands go up by about this many trunk lengths above the shoulders. */
const OVERHEAD = 1.05;

/** Is everything in the picture that this movement needs? One half of the body is enough. */
export function placementOf(move: MoveId, frame: Frame | null, aspect: number): Placement {
  if (!frame) return "nobody";
  const { points } = frame;
  const isIn = ({ x, y }: Point) => x > EDGE && x < aspect - EDGE && y > EDGE && y < 1 - EDGE;
  const trunk = Math.max(...[0, 1].map((side) =>
    Math.hypot(points[L.shoulder + side].x - points[L.hip + side].x, points[L.shoulder + side].y - points[L.hip + side].y)));
  if (trunk < SMALLEST) return "too_far";
  const halves = [0, 1].map((side) => NEEDED[move].map((i) => points[i + side]));
  if (!halves.some((half) => half.every(isIn))) return "too_close";
  if (move === "press" && Math.max(points[L.shoulder].y, points[L.shoulder + 1].y) + OVERHEAD * trunk > 1) return "too_close";
  return halves.some((half) => half.every(({ v }) => v >= SURE)) ? "good" : "nobody";
}

/** One set from the first look to its end. Knows no camera and no screen. */
export function createSession(model: Model) {
  const judge = createJudge(model);
  let phase: SessionState["phase"] = "placing";
  let placement: Placement = "nobody";
  let goodSince: number | null = null;
  let ready = 0;
  let seenAt = -Infinity;
  let isGap = true;
  let activeAt = 0;
  let others = 0;
  let told = 0;
  let last: Verdict | null = null;
  const reps: Verdict[] = [];
  const refused: Verdict[] = [];

  const take = (verdict: Verdict) => {
    if (verdict.kind === "other") {
      if (phase !== "running" || verdict.reach < WORTH) return;
      others += 1;
      refused.push(verdict);
    } else {
      others = 0;
      // Whoever begins at once is not made to wait, but a movement nobody could see begins nothing.
      if (phase === "placing" && (verdict.kind === "unseen" || placement !== "good")) return;
      phase = "running";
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
        } else if (t - seenAt > GAP_MS) {
          placement = "nobody";
          if (!isGap) judge.lose();
          isGap = true;
        }
        goodSince = placement === "good" ? (goodSince ?? t) : null;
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
        isOther: others >= OTHERS,
        isLost: phase === "running" && t - seenAt > LOST_MS,
        progress: values.length > 0 ? Math.max(...values) : 0,
        side: judge.side(),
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
  best: Verdict | null;
  worst: Verdict | null;
};

export function summarize(reps: Verdict[]): Summary {
  const count = new Map<FaultId, number>();
  for (const id of reps.flatMap(({ faults }) => faults)) count.set(id, (count.get(id) ?? 0) + 1);
  const faults = [...count].map(([id, times]) => ({ id, reps: times })).sort((a, b) => b.reps - a.reps);
  const of = (kind: Verdict["kind"]) => reps.filter((rep) => rep.kind === kind);
  // The rep that shows the mistake the advice is about.
  const wrong = of("fault").filter((rep) => rep.faults[0] === faults[0]?.id);
  return {
    reps: reps.length,
    good: of("good").length,
    unseen: of("unseen").length,
    faults,
    best: of("good").sort((a, b) => a.worst - b.worst)[0] ?? null,
    worst: (wrong.length > 0 ? wrong : of("fault")).sort((a, b) => b.worst - a.worst)[0] ?? null,
  };
}
