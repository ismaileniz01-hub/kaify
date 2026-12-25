/** One movement away from the start and back. Times in milliseconds. */
export type Swing = { from: number; top: number; to: number; low: number; high: number };
type Sample = { t: number; p: number };

/** A movement from this size on was meant as a rep. Whether it was a good one is judged afterwards. */
export const ATTEMPT = 0.25;
/** The way back must cover this share of the way out. */
const BACK = 0.45;
/** Back by less than this it may still be going on, so the end is awaited longer. */
const SURELY_BACK = 0.75;
/** Within this share of the way the movement counts as "at the start". */
const NEAR = 0.1;
const SETTLE_MS = 160;
const UNSURE_MS = 420;
/** Rising by this much on the way into the past, the movement before this one has been reached. */
const EARLIER = 0.12;
/** Lower than this is before the start: the weights are still being lifted to it, or are already put down. */
const BEFORE = -0.2;
/** One end of a rep this much lower than the other means that. The rep then begins or ends at the height of the other end. */
const LIFTED = 0.35;
const LEVEL = 0.15;
const LONGEST_MS = 15_000;
const SHORTEST_MS = 350;

/** Cuts a stream of progress values into swings of at least this size. Knows nothing about bodies. */
export function createSwings(least = ATTEMPT) {
  let samples: Sample[] = [];
  let low: Sample | null = null;
  let high: Sample | null = null;
  let back: Sample | null = null;

  const finish = (): Swing | null => {
    const [start, top, end] = [low!, high!, back!];
    // Back from the top to the nearest low place: the rest before may have been lower still.
    let lowBefore = top;
    for (const sample of samples.filter((s) => s.t >= start.t && s.t <= top.t).reverse()) {
      if (sample.p < lowBefore.p) lowBefore = sample;
      else if (sample.p > lowBefore.p + EARLIER && lowBefore.p < (top.p + start.p) / 2) break;
    }
    const base = Math.max(lowBefore.p, end.p);
    const way = top.p - base;
    const lowest = Math.min(lowBefore.p, end.p);
    const isLifted = lowest < BEFORE && base - lowest > LIFTED;
    const [first, last] = isLifted ? [base + LEVEL, base + LEVEL] : [lowBefore.p + NEAR * way, end.p + NEAR * way];
    const before = samples.filter((s) => s.t >= lowBefore.t && s.t <= top.t && s.p <= first).at(-1) ?? lowBefore;
    const after = samples.find((s) => s.t > top.t && s.p <= last) ?? end;
    samples = samples.filter((s) => s.t >= after.t);
    low = end;
    high = back = null;
    return after.t - before.t < SHORTEST_MS || top.p - (least < ATTEMPT ? lowest : 0) < least ? null : { from: before.t, top: top.t, to: after.t, low: isLifted ? base : lowest, high: top.p };
  };

  return {
    /** Where the running swing began and how far it went; null between two swings. */
    current: (): { from: number; high: number; isBack: boolean } | null =>
      low && high ? { from: low.t, high: high.p, isBack: back !== null } : null,
    push(t: number, p: number): Swing | null {
      const now = { t, p };
      samples.push(now);
      if (t - samples[0].t > LONGEST_MS) samples = samples.filter((s) => t - s.t <= LONGEST_MS);
      if (!low) {
        low = now;
        return null;
      }
      if (!high) {
        if (p <= low.p) low = now;
        else if (p - low.p >= least) high = now;
        return null;
      }
      if (t - low.t > LONGEST_MS && t - high.t > LONGEST_MS / 2) {
        // Stopped somewhere on the way: from here on it is a new start.
        low = now;
        high = back = null;
        return null;
      }
      if (p >= high.p) {
        high = now;
        back = null;
        return null;
      }
      // Weights that hung down before the first rep do not go back there after it.
      const way = high.p - Math.max(low.p, Math.min(BEFORE, high.p - least));
      if (high.p - p < BACK * way && !back) return null;
      if (!back || p < back.p) {
        // Creeping on at the end of a rep must not delay its result.
        back = { t: back && back.p - p < 0.012 ? back.t : t, p };
      }
      const wait = high.p - back.p >= SURELY_BACK * way ? SETTLE_MS : UNSURE_MS;
      return t - back.t >= wait || p - back.p >= least / 2 ? finish() : null;
    },
    reset() {
      samples = [];
      low = high = back = null;
    },
  };
}
