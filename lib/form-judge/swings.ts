/**
 * One movement away from the start and back. Times in milliseconds. `rest` is just before it sets off and when
 * it is farthest back afterwards: between `from` and `to` an arm that comes to be straight is still bent.
 */
export type Swing = {
  from: number; top: number; to: number; low: number; high: number; rest: readonly [number, number];
  /** How long the middle of the way took, out and back: rests at either end do not count. */
  pace: readonly [number, number];
  /** Stood at the top before going back: the way back begins here, not at `top`. */
  leave?: number;
  /** Over at the top: the way back is still to come, the way out stands for it. The rest after it is how the person stands. */
  isHeld?: boolean;
};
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
/** So long before a rep has visibly begun it sets off. Earlier than that is the end of the one before. */
const SET_OFF_MS = 250;
/** Whoever comes to rest later than this after a rep does something else. */
const REST_MS = 1_200;
const LONGEST_MS = 15_000;
const SHORTEST_MS = 350;
/** Whoever has not come higher for this long at the end of a complete way has done the rep and wants to hear about it. */
const HELD_MS = 1_500;
const HELD_FROM = 0.75;
/** Rising by less than this is standing. The height sinks slowly while the size of the person is learned anew. */
const RISING = 0.04;
/** Lower than this the way back has begun. When the set ends, whoever walks to the phone may look lower than that. */
const STANDING = 0.15;
const SUNK = 0.35;
/** A rep of this kind is at least so large. */
const COMPLETE = 0.5;

/** Whoever is this near to the top and comes no higher for this long has arrived. */
const ALMOST = 0.2;
const ARRIVED_MS = 600;
/**
 * The highest moment just after arriving at the top: the hips open to the very end, but somebody who stands there for long
 * seems to grow while the size of the person is learned anew. Given backwards, the same just before going back.
 */
function standsAt(samples: Sample[], top: Sample): Sample {
  const soon = (from: Sample) => samples.slice(samples.indexOf(from)).filter(({ t }) => Math.abs(t - from.t) <= ARRIVED_MS);
  const highest = (of: Sample[]) => of.reduce((a, b) => (b.p > a.p ? b : a));
  const arrived = samples.find((s) => s.p >= top.p - ALMOST && highest(soon(s)).p <= s.p + RISING);
  return arrived ? highest(soon(arrived)) : top;
}

/** The middle of the way: between these shares of it. */
const MIDDLE = [0.2, 0.8] as const;
/** Milliseconds between the two heights on the way back, or on the way out when the samples are given backwards. */
function paceOf(samples: Sample[], base: number, top: number): number {
  const [near, far] = MIDDLE.map((share) => base + share * (top - base));
  const end = samples.findIndex(({ p }) => p <= near);
  if (end < 1) return Infinity;
  const begin = samples.slice(0, end).findLastIndex(({ p }) => p >= far);
  if (begin < 0) return Infinity;
  /** Between two pictures, where the height was passed. */
  const passed = (i: number, level: number) => {
    const [a, b] = [samples[i], samples[i + 1]];
    return a.t + ((b.t - a.t) * (a.p - level)) / (a.p - b.p || 1);
  };
  return Math.abs(passed(end - 1, near) - passed(begin, far));
}

/**
 * Cuts a stream of progress values into swings of at least this size. Knows nothing about bodies. With `endsAtTop` a rep is
 * also over when its top is held: somebody who begins and ends standing.
 */
export function createSwings(least = ATTEMPT, endsAtTop = false) {
  let samples: Sample[] = [];
  let low: Sample | null = null;
  let high: Sample | null = null;
  let back: Sample | null = null;
  let beforeHeld: { samples: Sample[]; low: Sample; high: Sample } | null = null;
  let mustGoBack = false;

  const finish = (): Swing | null => {
    const [start, top, end] = [low!, high!, back!];
    mustGoBack = false;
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
    const rest = isLifted ? ([before.t, after.t] as const) : ([Math.max(lowBefore.t, before.t - SET_OFF_MS), Math.max(after.t, Math.min(end.t, after.t + REST_MS))] as const);
    const pace = [
      paceOf(samples.filter((s) => s.t >= lowBefore.t && s.t <= top.t).reverse(), Math.max(lowBefore.p, base), top.p),
      paceOf(samples.filter((s) => s.t >= top.t && s.t <= end.t), Math.max(end.p, base), top.p),
    ] as const;
    const whole = endsAtTop ? samples.filter((s) => s.t >= before.t && s.t <= after.t) : [];
    samples = samples.filter((s) => s.t >= top.t);
    low = end;
    high = back = null;
    const stands = endsAtTop ? { top: standsAt(whole, top).t, leave: standsAt([...whole].reverse(), top).t } : { top: top.t };
    return after.t - before.t < SHORTEST_MS || top.p - (least < ATTEMPT ? lowest : 0) < least ? null : { from: before.t, ...stands, to: after.t, low: isLifted ? base : lowest, high: top.p, rest, pace };
  };

  /** The rep is complete and the person stands. When the set ends nobody has to stand for a while. */
  const held = (now: Sample, isEnd = false): Swing | null => {
    if (mustGoBack && !isEnd) return null;
    const [start, top] = [low!, high!];
    const arrived = standsAt(samples.filter((s) => s.t >= start.t), top);
    if (top.p < HELD_FROM || top.p - now.p > (isEnd ? SUNK : STANDING) || (!isEnd && now.t - arrived.t < HELD_MS)) return null;
    const way = top.p - start.p;
    if (way < COMPLETE) return null;
    const out = samples.filter((s) => s.t >= start.t && s.t <= now.t);
    const before = out.filter((s) => s.t <= top.t && s.p <= start.p + NEAR * way).at(-1) ?? start;
    // The top is where the way ends, not the highest moment of standing.
    const reached = arrived.t > before.t ? arrived : top;
    if (reached.t - before.t < SHORTEST_MS / 2) return null;
    const from = Math.max(start.t, before.t - SET_OFF_MS);
    const pace = paceOf(out.filter((s) => s.t <= top.t).reverse(), start.p, top.p);
    beforeHeld = { samples, low: start, high: top };
    samples = samples.filter((s) => s.t >= reached.t);
    low = now;
    high = back = null;
    return { from: before.t, top: reached.t, to: now.t, low: start.p, high: top.p, rest: [from, now.t], pace: [pace, pace], isHeld: true };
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
        mustGoBack = false;
        return null;
      }
      if (p >= high.p) {
        high = now;
        back = null;
        return endsAtTop ? held(now) : null;
      }
      if (endsAtTop && !back) {
        const swing = held(now);
        if (swing) return swing;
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
    /** The set ends here: a swing that is already on its way back counts as it is. */
    end: (): Swing | null => (high && back ? finish() : high && endsAtTop ? held(samples[samples.length - 1], true) : null),
    /** The rep that was over at the top just now could not be told yet: it goes on until its way back was seen. */
    seeWayBack() {
      if (!beforeHeld) return;
      ({ samples, low, high } = beforeHeld);
      mustGoBack = true;
    },
    reset() {
      samples = [];
      low = high = back = null;
      mustGoBack = false;
    },
  };
}
