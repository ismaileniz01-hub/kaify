import { createSwings, type Swing } from "./swings";

/** Smaller than this is swaying, not half a rep. */
const LEAST = 0.14;
/** With hands and feet on the floor nobody sways. */
const LEAST_PROPPED = 0.07;
const MOST = 0.6;
/** With hands and feet on the floor even half of the way is meant as a rep, and the body cannot swing back. */
const MOST_PROPPED = 1;
/** A body swings back for a moment after a rep. Whoever begins again does so a little later, but not much later. */
const SOONEST_MS = 550;
/** Hanging from a bar it swings back for longer. */
const SOONEST_HANGING_MS = 900;
const LATEST_MS = 5_000;
/** One rep in between may have been too small to notice. */
const LATEST_PROPPED_MS = 9_000;
const SHORTEST_MS = 600;
/** It takes about as long as the reps before it and begins about where they began. */
const LENGTH = [0.5, 2] as const;
const START = 0.25;
const OVERLAP_MS = 200;
/** So many alike are no accident, even when no rep came before them. */
const IN_A_ROW = 3;
/** Waiting for the first rep: so little movement for so long. */
const STILL = 0.04;
/** Whoever hangs from a bar sinks a little before pulling. */
const STILL_HANGING = 0.1;
const STILL_MS = 1_000;
/** It has begun when it covered this share of its way. */
const SET_OFF = 0.3;
const KEEP_MS = 8_000;

const middle = (values: number[]) => [...values].sort((a, b) => a - b)[values.length >> 1];

/**
 * Finds the reps that were given up long before the turn. By itself such a small movement means nothing, so it counts
 * only between reps, in their rhythm, or when it comes again and again. A coach says something there; the judge never gets to see it.
 */
export function createHalves({ hanging: isHanging = false, propped: isPropped = false }: { hanging?: boolean; propped?: boolean } = {}) {
  const soonest = isHanging ? SOONEST_HANGING_MS : SOONEST_MS;
  const latest = isPropped ? LATEST_PROPPED_MS : LATEST_MS;
  const small = createSwings(isPropped ? LEAST_PROPPED : LEAST);
  let reps: Swing[] = [];
  let lastEnd = -Infinity;
  let alone: Swing[] = [];
  let path: Array<{ t: number; p: number }> = [];

  /** Did the person wait at the start for a moment, go a little way and come back to it? Then that was the first rep. */
  const startsStill = ({ from, low }: Swing): boolean => {
    const before = path.filter(({ t }) => t <= from && t >= from - STILL_MS).map(({ p }) => p);
    return path.length > 0 && path[0].t <= from - STILL_MS && Math.max(...before) - Math.min(...before) <= (isHanging ? STILL_HANGING : STILL) && Math.abs(low) <= START;
  };

  /** Slow reps creep off long before they move, a body that swings back does not. */
  const setsOff = ({ from, top, high }: Swing): number => {
    const way = path.filter(({ t }) => t >= from && t <= top);
    const least = (way[0]?.p ?? high) + SET_OFF * (high - (way[0]?.p ?? high));
    return way.filter(({ p }) => p <= least).at(-1)?.t ?? from;
  };

  /** Is this movement, too small to be judged, half a rep of this set? */
  const fits = (swing: Swing): boolean => {
    const long = swing.to - swing.from;
    if (long < SHORTEST_MS || swing.high - swing.low > (isPropped ? MOST_PROPPED : MOST)) return false;
    // Before the first rep only the same small movement several times in a row shows what was meant.
    const like = reps.length > 0 ? reps : alone;
    const start = setsOff(swing);
    const pause = start - (reps.length > 0 ? lastEnd : (alone.at(-1)?.to ?? -Infinity));
    const usual = middle(like.map(({ from, to }) => to - from));
    const isAlike = pause >= soonest && pause <= latest && long >= LENGTH[0] * usual && swing.to - start <= LENGTH[1] * usual && Math.abs(swing.low - middle(like.map(({ low }) => low))) <= START;
    if (reps.length === 0) {
      if (alone.length === 0 && startsStill(swing)) {
        alone = [swing, swing];
        return true;
      }
      alone = isAlike ? [...alone, swing] : [swing];
      return alone.length >= IN_A_ROW;
    }
    if (isAlike) lastEnd = swing.to;
    return isAlike;
  };

  return {
    fits,
    /** A rep that was judged. */
    rep(swing: Swing) {
      reps.push(swing);
      lastEnd = swing.to;
    },
    /** `isBusy`: a movement large enough for the judge is going on. */
    push(t: number, p: number, isBusy: boolean): Swing | null {
      path = [...path.filter((one) => t - one.t < KEEP_MS), { t, p }];
      const swing = small.push(t, p);
      return swing && !isBusy && swing.from > lastEnd - OVERLAP_MS && fits(swing) ? swing : null;
    },
    lose() {
      small.reset();
      reps = [];
      alone = [];
      path = [];
    },
  };
}
