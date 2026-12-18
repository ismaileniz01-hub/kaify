/** A rep progress that changes by more than this between two pictures did not come from a muscle. */
const JUMP = 0.45;
const JUMP_PER_S = 4.5;
/** So long a jump is doubted. Afterwards it is believed. */
const DOUBT_MS = 900;
/** Back within this distance of the value before the jump: it was a wrong reading. */
const BACK = 0.3;

/**
 * A weight in front of an arm makes the model put the joint somewhere else for a moment. The progress then
 * drops to the floor and comes back, which would count as two reps. Such a jump is bridged.
 */
export function createDespiker() {
  let last: { t: number; p: number } | null = null;
  let doubted: { since: number } | null = null;
  return (t: number, p: number): number | null => {
    if (last === null) {
      last = { t, p };
      return p;
    }
    const gap = Math.max(1, t - last.t);
    if (doubted) {
      if (Math.abs(p - last.p) <= BACK || t - doubted.since > DOUBT_MS) {
        doubted = null;
        last = { t, p };
        return p;
      }
      return null;
    }
    if (gap < 400 && Math.abs(p - last.p) > Math.max(JUMP, (JUMP_PER_S * gap) / 1000)) {
      doubted = { since: t };
      return null;
    }
    last = { t, p };
    return p;
  };
}
