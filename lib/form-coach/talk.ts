/**
 * What the coach says between the corrections: encouragement when it gets hard, a word of praise,
 * a reminder to stay tight. Corrections always go first; this only fills the silence, and never often.
 */

/** Groups of lines in text/<lang>.json. One line of a group is picked, never the same twice in a row. */
export const TALK_IDS = [
  "good", "push", "grind", "half", "posture", "extra", "idle", "hold",
  "rest", "rest_soon", "set_go", "last_set", "exercise_done", "workout_done",
] as const;
export type TalkId = (typeof TALK_IDS)[number];
export type TalkText = Record<TalkId, string[]>;

/** Everything the talker needs to know about this moment of the set. */
export type TalkMoment = {
  /** Milliseconds, any clock. */
  t: number;
  reps: number;
  /** Planned reps, 0 when unknown. */
  target: number;
  /** Seconds the last rep took, null before the first one. */
  repSeconds: number | null;
  /** A mistake is on the screen, or the person is not seen well. */
  isBusy: boolean;
  /** The exercise is held instead of repeated. */
  isHold: boolean;
};

/** Between two lines that are not corrections. */
const GAP_MS = 9_000;
/** After a correction the person needs a moment to think. */
const AFTER_CORRECTION_MS = 4_000;
const IDLE_MS = 6_000;
const HOLD_GAP_MS = 12_000;
/** A rep this much slower than the usual one is a hard one. */
const GRIND = 1.4;
const GRIND_FROM = 4;

const median = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;

/** Chooses lines in a random order and starts over when all were used. */
export function createPicker(random: () => number = Math.random) {
  const left = new Map<TalkId, string[]>();
  const last = new Map<TalkId, string>();
  return (id: TalkId, lines: readonly string[]): string | null => {
    if (lines.length === 0) return null;
    let bag = left.get(id) ?? [];
    if (bag.length === 0) {
      bag = [...lines];
      if (bag.length > 1) bag = bag.filter((line) => line !== last.get(id));
    }
    const [line] = bag.splice(Math.floor(random() * bag.length), 1);
    left.set(id, bag);
    last.set(id, line);
    return line;
  };
}

/** Decides during one set when something is said, and about what. */
export function createTalker() {
  let quietUntil = -Infinity;
  let reps = 0;
  let repAt: number | null = null;
  let startedAt: number | null = null;
  let turn = 0;
  let isIdleSaid = false;
  const durations: number[] = [];

  const say = (id: TalkId, t: number, gap = GAP_MS): TalkId => {
    quietUntil = t + gap;
    return id;
  };

  return {
    /** Something else was said, such as a correction or "last two". */
    spoke(t: number) {
      quietUntil = Math.max(quietUntil, t + AFTER_CORRECTION_MS);
    },

    next({ t, reps: now, target, repSeconds, isBusy, isHold }: TalkMoment): TalkId | null {
      startedAt ??= t;
      const isNewRep = now > reps;
      const usual = median(durations.slice(0, GRIND_FROM));
      if (isNewRep) {
        reps = now;
        repAt = t;
        isIdleSaid = false;
        if (repSeconds !== null) durations.push(repSeconds);
      }
      if (isBusy) {
        quietUntil = Math.max(quietUntil, t + AFTER_CORRECTION_MS);
        return null;
      }
      const isHard = isNewRep && repSeconds !== null && durations.length > GRIND_FROM && repSeconds > usual * GRIND;
      // Help in a hard moment does not wait for the usual pause.
      if (isHard && t > quietUntil - GAP_MS + AFTER_CORRECTION_MS) return say("grind", t);
      if (t < quietUntil) return null;

      if (isHold) {
        if (t - startedAt < HOLD_GAP_MS / 2) return null;
        turn += 1;
        return say(turn % 2 ? "hold" : "posture", t, HOLD_GAP_MS);
      }
      if (isNewRep) {
        if (target > 0 && now > target) return say("extra", t);
        if (target >= 8 && now === Math.ceil(target / 2)) return say("half", t);
        if (target >= 5 && now === target - 1) return say("push", t);
        if (now < 3) return null;
        turn += 1;
        return say(turn % 3 === 0 ? "posture" : turn % 3 === 1 ? "good" : "push", t);
      }
      // Standing still before the planned reps are done.
      const isWaiting = repAt !== null && t - repAt > IDLE_MS && (target === 0 || now < target);
      if (!isWaiting || isIdleSaid) return null;
      isIdleSaid = true;
      return say("idle", t);
    },
  };
}
