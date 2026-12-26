import type { Frame } from "@/lib/form-coach/frame";
import { createTracker } from "@/lib/form-coach/tracker";
import { createBuilder, type Build } from "./body";
import { describe, type Features } from "./features";
import { heightOf, progressOf, RULES, type Limb, type MoveId } from "./moves";
import { ATTEMPT, createSwings, type Swing } from "./swings";

export type Attempt = { limb: Limb; swing: Swing; features: Features; build: Build };

const KEEP_MS = 16_000;
/** Somebody who stands straight sets the height that a squat is measured from. It fades slowly if it was a misreading. */
const LEAST = 0.8;
const MOST = 1.15;
const FADE = 0.0004;

/** Finds the reps of one movement in a stream of pictures and describes each. Does not judge. */
export function createWatcher(move: MoveId) {
  const tracker = createTracker();
  const builder = createBuilder();
  const swings = new Map(RULES[move].limbs.map((limb) => [limb, createSwings(ATTEMPT, RULES[move].endsAtTop)]));
  let frames: Frame[] = [];
  let most = LEAST;
  let progress: Partial<Record<Limb, number>> = {};
  let build: Build | null = null;

  return {
    push(raw: Frame): Attempt[] {
      const frame = tracker.push(raw);
      build = builder.push(frame);
      frames.push(frame);
      if (frame.t - frames[0].t > KEEP_MS) frames = frames.filter((one) => frame.t - one.t <= KEEP_MS);
      if (!build) return [];
      const found: Attempt[] = [];
      progress = {};
      for (const [limb, counter] of swings) {
        const height = heightOf(move, limb, frame, build);
        if (RULES[move].height === "hips") most = Math.min(MOST, Math.max(LEAST, height, most - FADE));
        const p = progressOf(move, height, most);
        progress[limb] = p;
        const swing = counter.push(frame.t, p);
        if (swing) found.push({ limb, swing, features: describe(frames, swing, build, limb), build });
      }
      return found;
    },
    /** The set ends: whoever stops right after the last rep did that rep too. */
    end(): Attempt[] {
      const known = build;
      if (!known) return [];
      return [...swings].flatMap(([limb, counter]) => {
        const swing = counter.end();
        return swing ? [{ limb, swing, features: describe(frames, swing, known, limb), build: known }] : [];
      });
    },
    /** A rep that was over at the top is not over yet: its way back is needed too. */
    seeWayBack: (limb: Limb) => swings.get(limb)?.seeWayBack(),
    /** How far each limb is right now. */
    progress: () => progress,
    /** When each limb began the swing it is in. */
    since: (): number[] => [...swings.values()].flatMap((counter) => counter.current()?.from ?? []),
    running: () => [...swings.values()].some((counter) => counter.current() !== null),
    /** The movement that is going on already went far enough to be judged. */
    isRep: () => [...swings.values()].some((counter) => (counter.current()?.high ?? 0) >= ATTEMPT),
    frames: () => frames,
    /** The person was lost: what comes next is a new movement. */
    lose() {
      tracker.reset();
      for (const counter of swings.values()) counter.reset();
    },
  };
}
