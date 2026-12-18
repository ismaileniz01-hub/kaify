import { SESSION_RULES } from "./instruction";

/** One finished rep. Times are in milliseconds, `high` and `low` are the rep progress at the turn and at the end (0 start, 1 turn). */
export type Rep = {
  from: number;
  /** Arrival at and departure from the turning point. */
  turnFrom: number;
  turnTo: number;
  to: number;
  low: number;
  high: number;
};

type Sample = { t: number; p: number };

/** Within this distance of an end the movement counts as "at the end". */
const DWELL = 0.06;
/** Movement against the current direction that cannot be noise any more. */
const REVERSAL = 0.12;
/** The way back must cover this share of the way out before a rep can be complete. */
const RETURN = 0.6;
/** A movement from this size on was meant as a rep, even if it is too short to count. */
const ATTEMPT = 0.3;
const ATTEMPT_MS = 400;
/** From here on a movement is treated as the beginning of a rep. */
const BEGUN = 0.25;
const SETTLE_MS = 250;
const TREMBLE = 0.01;
const MAX_REP_MS = 30_000;

/**
 * Counts reps from one number that runs from 0 (start) to 1 (turn) and back.
 * It looks at the size of each swing, not at fixed positions, so a camera that
 * stands a little off still counts correctly.
 */
export function createRepCounter() {
  let samples: Sample[] = [];
  let phase: "rest" | "out" | "back" = "rest";
  let low: Sample | null = null;
  let high: Sample | null = null;
  let back: Sample | null = null;
  let attempt: Sample | null = null;

  const finish = (): Rep => {
    const [start, top, end] = [low!, high!, back!];
    const beforeTop = samples.filter((s) => s.t <= top.t);
    const afterTop = samples.filter((s) => s.t >= top.t);
    const atTop = (s: Sample) => s.p >= top.p - DWELL;
    const left = beforeTop.filter((s) => s.p <= start.p + DWELL).at(-1) ?? start;
    const arrived = beforeTop.filter((s) => s.t >= left.t && atTop(s))[0] ?? top;
    const departed = afterTop.filter(atTop).at(-1) ?? top;
    const home = afterTop.find((s) => s.t >= departed.t && s.p <= end.p + DWELL) ?? end;
    samples = samples.filter((s) => s.t >= home.t);
    phase = "rest";
    low = end;
    high = null;
    back = null;
    return {
      from: left.t,
      turnFrom: arrived.t,
      turnTo: departed.t,
      to: home.t,
      low: end.p,
      high: top.p,
    };
  };

  return {
    /** The rep under way: when it began and which half is running now. Null between reps. */
    current(): { from: number; half: "out" | "back"; halfFrom: number } | null {
      const now = samples.at(-1);
      if (!low || !now || (phase === "rest" && now.p - low.p < BEGUN)) return null;
      const bottom = low;
      const until = high?.t ?? now.t;
      const from = samples.filter((s) => s.t >= bottom.t && s.t <= until && s.p <= bottom.p + DWELL).at(-1)?.t ?? bottom.t;
      return phase === "back" ? { from, half: "back", halfFrom: high!.t } : { from, half: "out", halfFrom: from };
    },
    /** Returns the finished rep, or "short" after a movement that was too small to count. */
    push(t: number, p: number): Rep | "short" | null {
      const now = { t, p };
      samples.push(now);
      if (samples.length > 2 && t - samples[0].t > MAX_REP_MS) samples = samples.filter((s) => t - s.t <= MAX_REP_MS);

      if (phase === "rest") {
        if (!low || p <= low.p) {
          low = now;
          attempt = null;
        } else if (p - low.p >= SESSION_RULES.countFrom) {
          phase = "out";
          high = now;
          attempt = null;
        } else if (!attempt || p > attempt.p) {
          attempt = now;
        } else if (attempt.p - low.p >= ATTEMPT && attempt.p - p > (attempt.p - low.p) / 2) {
          const isShort = attempt.t - low.t >= ATTEMPT_MS;
          low = now;
          attempt = null;
          return isShort ? "short" : null;
        }
        return null;
      }
      if (phase === "out") {
        if (p >= high!.p) high = now;
        else if (high!.p - p >= REVERSAL) {
          phase = "back";
          back = now;
        }
        return null;
      }
      // Trembling at the end of a rep must not delay counting it.
      if (p < back!.p) back = { t: back!.p - p > TREMBLE ? t : back!.t, p };
      const returned = high!.p - back!.p >= RETURN * Math.min(1, high!.p - low!.p);
      if (!returned && p >= high!.p) {
        // Only a pause or a small bounce near the turning point.
        phase = "out";
        high = now;
        back = null;
        return null;
      }
      const turnedAgain = p - back!.p >= REVERSAL;
      return returned && (turnedAgain || t - back!.t >= SETTLE_MS) ? finish() : null;
    },
  };
}
