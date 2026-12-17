import { linesOf, type Line } from "./body-lines";
import {
  averageFrame, directionOf, facing, indexOf, measure, nearSide, perMetre, placeOf, pointOf, SIDES, turnFrame, turnNeeded,
  type Frame, type Place, type Point, type Scene, type Side,
} from "./frame";
import { SESSION_RULES, landmarksOf, type Check, type Instruction } from "./instruction";
import { createRepCounter, type Rep } from "./rep-counter";
import { summarizeSet } from "./result";
import { SIGNALS } from "./signals";
import { createTracker } from "./tracker";
import { canCountFrom, isOwnDirection, trustsFrom } from "./places";
import type { Detection, IssueId, JointId, Limit, SetResult, SignalDef, SignalId } from "./types";

export type LiveStatus = "step_back" | "move" | "hold_still" | "begin" | "lost" | null;

/** What the screen shows while a set is running. Only codes and numbers. */
export type LiveState = {
  phase: "waiting" | "running" | "ended";
  status: LiveStatus;
  reps: number;
  seconds: number;
  /** The mistake to show now; it stays a moment so it can be read. */
  fault: IssueId | null;
  /** The parts of the body to draw in red. */
  lines: Line[];
  /** The correction to speak, and a number that changes each time it must be spoken again. */
  cue: IssueId | null;
  cueCount: number;
  /** Goes up when a mistake that was pointed out is gone. `praise` is true for a moment after it. */
  praiseCount: number;
  praise: boolean;
  /** The last movements were too short to count as reps. */
  tooShort: boolean;
  /** How long the last counted rep took. */
  repSeconds: number | null;
  /** How many of the checks of this exercise work from where the phone stands; null until that is known. */
  checking: { from: Place; can: number; all: number } | null;
};

/** The followed body points, and the joint that does the work. Changes with every picture. */
export type LivePose = {
  points: Point[];
  /** Point numbers of the angle at `b`, its size in degrees and the progress of the rep (1 = far enough). */
  main: { a: number; b: number; c: number; degrees: number; progress: number } | null;
};

type Values = Partial<Record<SignalId, number | null>>;
type Sample = { t: number; hip: Point | null; values: Record<Side, Values>; /** 0 at the start of a rep, 1 at the turn. */ progress: Record<Side, number | null> };
type Seen = { found: IssueId[]; unseen: IssueId[] };
type BySignal = Extract<Detection, { by: "signal" }>;
type Shown = { linesUntil: number; textUntil: number; lines: Line[] };

/** After this long without all points, the set may start with the points it cannot do without. */
const STRICT_MS = 4_000;
const IN_PICTURE = 0.3;
/** Ask for another place this long, then start and judge only what can be seen from here. */
const TURN_MS = 8_000;
/** Not being seen well for this long means that the phone stands in a bad place. */
const BAD_PLACE_MS = 9_000;
const LOST_MS = 3_000;
/** Someone who turned this far away from how they stood at the start, for this long, is followed there. */
const TURNED = 35;
const TURNED_MS = 1_500;
/** Someone who has not been still after this long has simply begun. */
const NO_WAIT_MS = 5_000;
/** The start of someone's own movement may be this far from the expected one, as a share of a rep. */
const OWN_START = 0.6;
/** A still body moves less than this, in torso lengths. */
const STILL = 0.05;
/** The set ends by itself after this long without the person or without a movement. */
const GONE_MS = 5_000;
const IDLE_MS = 10_000;
/** Once the planned reps are done, standing still this long means that the set is over. */
const DONE_MS = 4_000;
/** Rep progress must change by this much to count as movement. */
const MOVED = 0.2;
const LEFT_POSE_MS = 2_000;
/** Turning or standing up by this many degrees ends an exercise that has no reps. */
const LEFT_POSE_TILT = 35;
/** Wait this long for the clearly visible side before trusting the far side. */
const FAR_SIDE_MS = 500;
const UNIT_MS = 1_000;
/** Share of a rep in which a joint must be seen before anything is said about it. */
const READABLE = 0.6;
/** Pictures per second needed to judge speed. */
const MIN_FPS = 8;
/** Without reps, a drift such as the head dropping is judged over this much time. */
const DRIFT_MS = 5_000;
/** Ending a "rep" this far from where it began, in torso lengths, is walking. */
const WALKED = 0.6;
/** A mistake stays on the screen this long after it was last seen. */
const LINES_MS = 500;
const TEXT_MS = 2_500;
/** From the second rep on the red is short, so it goes out before the next rep is judged. */
const AGAIN_MS = 1_200;
const PRAISE_MS = 2_500;
const JOINT_OF: Partial<Record<SignalId, JointId>> = { elbow: "elbow", arm_raise: "shoulder", hip: "hip", knee: "knee" };
const SEVERITY_ORDER = { stop: 0, fix: 1, tip: 2 } as const;

const isOutside = (limit: Limit, value: number): boolean => {
  if ("below" in limit) return value < limit.below;
  if ("above" in limit) return value > limit.above;
  return value < limit.outside[0] || value > limit.outside[1];
};

/** Turns one measurement over time into values that can be compared with a limit. */
function trace(measureAs: BySignal["measure"], values: number[]): number[] {
  if (measureAs === "min" || measureAs === "max") return values;
  let low = Infinity;
  let high = -Infinity;
  return values.map((value) => {
    low = Math.min(low, value);
    high = Math.max(high, value);
    if (measureAs === "rise") return value - low;
    if (measureAs === "fall") return high - value;
    return high - low;
  });
}

/** Limits such as "the knee must reach 80" are only known to be missed when the rep is over. */
const isKnownAtEnd = ({ measure: by, limit }: BySignal): boolean =>
  (by === "range" && "below" in limit) || (by === "max" && "below" in limit) || (by === "min" && "above" in limit);

/** "Between 1 and 2.6 at its largest": too large is known at once, too small only at the end. */
const whileMoving = ({ measure: by, limit }: BySignal): Limit =>
  by === "max" && "outside" in limit ? { above: limit.outside[1] } : limit;

/** True when the limit is broken right now. */
function isBrokenNow(detect: BySignal, values: number[]): boolean {
  const limit = whileMoving(detect);
  const value = values.at(-1);
  if (value === undefined || isKnownAtEnd(detect)) return false;
  if (!isOutside(limit, trace(detect.measure, values).at(-1) ?? value)) return false;
  // Swinging back to where the rep began is the correction, not the mistake.
  return detect.measure !== "range" || !("above" in limit) || Math.abs(value - values[0]) > limit.above / 2;
}

/** True when the limit is broken without interruption for long enough to be more than noise. */
function isBroken(
  detect: BySignal,
  points: Array<{ t: number; value: number }>,
): boolean {
  if (detect.measure === "max" && "outside" in detect.limit) {
    const least = detect.limit.outside[0];
    if (points.every((p) => p.value < least)) return true;
  }
  const limit = whileMoving(detect);
  // "Never got far enough" is only known at the end: the whole stretch has to stay below.
  if (detect.measure === "range" && "below" in limit) {
    return isOutside(limit, trace("range", points.map((p) => p.value)).at(-1) ?? 0);
  }
  if (isKnownAtEnd(detect)) {
    return points.every((p) => isOutside(limit, p.value));
  }
  const traced = trace(detect.measure, points.map((p) => p.value));
  let since: number | null = null;
  return traced.some((value, i) => {
    if (!isOutside(limit, value)) since = null;
    else since ??= points[i].t;
    return since !== null && points[i].t - since >= SESSION_RULES.minIssueMs;
  });
}

const isBothArms = (signal: SignalId) => (SIGNALS[signal] as SignalDef).kind === "sideDiff";
const otherSide = (side: Side): Side => (side === "left" ? "right" : "left");
const median = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;

const mergeLines = (...lists: Line[][]): Line[] => [
  ...new Map(lists.flat().map((line) => [line.join("-"), line] as const)).values(),
];

/** Watches one set. Feed it every analysed picture, or null when nobody was found. */
export function createSetAnalyser(instruction: Instruction, plannedReps = 0) {
  const { rep: rule, hold, checks } = instruction;
  const rules = SESSION_RULES;
  const isReps = instruction.mode === "reps" && rule !== null;
  const mainSignal = rule?.signal ?? hold?.signal ?? null;
  const needed = [...new Set([...(mainSignal ? landmarksOf(mainSignal) : []), "shoulder" as const, "hip" as const])];
  // A missing pair such as both ankles must not stop a one-sided exercise for ever.
  const allPoints = [...new Set([...needed, ...instruction.landmarks])];

  // The distance between both hands is one number for the whole body, not one per side.
  const usesBothSides = mainSignal !== null && landmarksOf(mainSignal).some((landmark) => landmark.startsWith("left"));

  // From the side or at an angle the body hides its far half.
  let seesBothSides = instruction.view !== "side" && instruction.view !== "diagonal";

  const tracker = createTracker();
  const counters = { left: createRepCounter(), right: createRepCounter() };
  const scene: Scene = { view: instruction.view, rest: null, forward: 1 };
  const restValue: Record<Side, number> = { left: 0, right: 0 };
  const movedTo: Record<Side, number> = { left: 0, right: 0 };

  let phase: LiveState["phase"] = "waiting";
  let status: LiveStatus = "step_back";
  let near: Side = "left";
  let waitingSince: number | null = null;
  let still: Frame[] = [];
  let early: Frame[] = [];
  let samples: Sample[] = [];
  let startedAt = 0;
  let now = 0;
  let lastReadable = 0;
  let lastMovement = 0;
  let outOfPoseSince: number | null = null;
  let unitStart = 0;
  let heldMs = 0;
  let previous: Frame | null = null;
  let frames = { all: 0, readable: 0 };
  /** Frame counts up to the last rep or second, so leaving the picture afterwards costs nothing. */
  let framesInSet = frames;

  const units: Seen[] = [];
  const reps: Array<Rep & { side: Side }> = [];
  /** Smallest and largest angle of the working joint in each rep. */
  const angles: Array<{ low: number; high: number }> = [];
  /** From where the phone sees the person. Known once the set starts. */
  let place: Place | null = null;
  /** Degrees by which every picture is turned, so that the rules see the body from their own side. */
  let turn = 0;
  let hipsAtStart: number | null = null;
  let turnedSince: number | null = null;
  let scale: number | null = null;
  let untrusted = new Set<IssueId>();
  let badSince: number | null = null;
  let pose: LivePose | null = null;
  let pending: { rep: Rep; side: Side; at: number } | null = null;
  let streak: Partial<Record<IssueId, number>> = {};
  let cue: IssueId | null = null;
  let cueCount = 0;
  let lastCueAt = -Infinity;
  let praiseCount = 0;
  let praisedAt = -Infinity;
  /** Since when a limit has been broken without a break, per mistake and side. */
  const broken = new Map<string, { since: number; frames: number }>();
  const shown = new Map<IssueId, Shown>();
  /** When a mistake was last drawn while the rep was still running. */
  const drawnAt = new Map<IssueId, number>();
  const lastActive: Record<Side, number> = { left: -Infinity, right: -Infinity };
  let shortInARow = 0;
  let shortLinesUntil = 0;

  const restTorso = (): number => {
    const [shoulder, hip] = [scene.rest!.points[indexOf("shoulder", near)], scene.rest!.points[indexOf("hip", near)]];
    return Math.max(0.05, Math.hypot(shoulder.x - hip.x, shoulder.y - hip.y));
  };
  const sees = (frame: Frame, side: Side, points: readonly (typeof allPoints)[number][]) =>
    points.every((landmark) => pointOf(frame, landmark, side) !== null);

  /** Hidden behind the body is fine, cut off by the edge of the picture is not. */
  const isInPicture = (frame: Frame, side: Side) =>
    allPoints.every((landmark) => frame.points[indexOf(landmark, side)].v >= IN_PICTURE);

  const progress = (frame: Frame, side: Side): number | null => {
    if (!rule) return null;
    const value = measure(rule.signal, frame, side, scene);
    if (value === null) return null;
    const relative = rule.relative ? value - restValue[side] : value;
    return (relative - rule.start) / (rule.turn - rule.start);
  };

  const severityOf = (id: IssueId) => checks.find((check) => check.id === id)?.severity ?? "fix";
  const worstFirst = (a: IssueId, b: IssueId) => SEVERITY_ORDER[severityOf(a)] - SEVERITY_ORDER[severityOf(b)];

  /** Shows a mistake at once. `repeats` is in how many reps in a row it was seen, this one included. */
  function point(id: IssueId, lines: Line[], at: number, repeats: number, linesMs = LINES_MS) {
    const before = shown.get(id);
    shown.set(id, {
      linesUntil: Math.max(before?.linesUntil ?? 0, at + linesMs),
      textUntil: at + TEXT_MS,
      lines: before && before.linesUntil > at ? mergeLines(before.lines, lines) : lines,
    });
    // One mistake at a time is enough to think about, so a spoken one is not talked over.
    const severity = severityOf(id);
    const quiet = severity === "tip" ? rules.secondsBetweenTips : rules.secondsBetweenCues;
    const isUrgent = severity === "stop" && cue !== id;
    if (!isUrgent && (repeats < rules.repsBeforeCue || at - lastCueAt < quiet * 1000)) return;
    cue = id;
    cueCount += 1;
    lastCueAt = at;
  }

  /** Follows mistakes from rep to rep (or second to second) and notices when one is gone. */
  function follow(seen: Seen, at: number) {
    const next: typeof streak = {};
    for (const id of seen.found) next[id] = (streak[id] ?? 0) + 1;
    streak = next;
    if (!cue || seen.found.includes(cue) || seen.unseen.includes(cue)) return;
    cue = null;
    if (seen.found.length > 0) return;
    praiseCount += 1;
    praisedAt = at;
  }

  /** Arms or legs that do this rep. From the side only the near one is seen well enough to judge. */
  function workingSides(side: Side, from: number): Side[] {
    if (!seesBothSides || rule?.alternating) return [side];
    const other = otherSide(side);
    return usesBothSides || !rule || lastActive[other] >= from ? [side, other] : [side];
  }

  const limbsOf = (detect: Detection, side: Side, from: number): Side[] =>
    detect.by === "signal" && detect.limb === "support"
      ? [otherSide(side)]
      : workingSides(side, from);

  /** Is this moment part of the rep that the check is about? */
  const isInZone = ({ at }: BySignal, sample: Sample, side: Side, rep: Rep | null = null): boolean => {
    const p = sample.progress[side];
    if (at === undefined) return true;
    if (p === null) return false;
    // Once the rep is over, its own ends are known, also when it was too short.
    const [low, high] = rep ? [Math.min(rep.low, rep.high), rep.high] : [0, 1];
    const zone = rules.endZone * (high - low);
    return at === "start" ? p <= low + zone : p >= high - zone;
  };

  /** Left against right means something only while both work. */
  const canCompare = (detect: BySignal, side: Side, from: number): boolean =>
    !isBothArms(detect.signal) || !isReps || lastActive[otherSide(side)] >= from;

  /** Judges one rep or one second against every check. */
  function judge(from: number, to: number, side: Side, rep: Rep | null): Seen {
    const result: Seen = { found: [], unseen: [] };
    let wrongLimbs: Side[] = [];
    const toStart = rule?.effort === "toStart";
    const halves = rep && {
      out: [rep.from, rep.turnFrom] as const,
      back: [rep.turnTo, rep.to] as const,
    };
    const effort = halves && (toStart ? halves.back : halves.out);
    const ret = halves && (toStart ? halves.out : halves.back);

    const wrong = ({ id, detect }: Check): boolean | null => {
      if (untrusted.has(id)) return null;
      if (detect.by === "reach") {
        if (!rep) return null;
        return detect.end === "turn" ? rep.high < 1 - rules.reachTolerance : rep.low > rules.reachTolerance;
      }
      if (detect.by === "time") {
        if (!rep || !ret) return null;
        // A slow phone cannot time short moments.
        const pictures = samples.filter((x) => x.t >= rep.from && x.t <= rep.to).length;
        if (pictures / ((rep.to - rep.from) / 1000) < MIN_FPS) return null;
        const [a, b] = detect.part === "return" ? ret : detect.part === "pause" ? [rep.turnFrom, rep.turnTo] : [rep.from, rep.to];
        return isOutside(detect.limit, (b - a) / 1000);
      }
      if (!canCompare(detect, side, from)) return null;
      const drift = !rep && detect.measure === "range";
      const [a, b] =
        detect.during && effort && ret
          ? detect.during === "effort" ? effort : ret
          : [drift ? to - DRIFT_MS : from, to];
      const inside = samples.filter((s) => s.t >= a && s.t <= b && isInZone(detect, s, side, rep));
      const verdicts = limbsOf(detect, side, from).flatMap((limb) => {
        const points = inside.flatMap((s) => {
          const value = s.values[limb][detect.signal];
          return typeof value === "number" ? [{ t: s.t, value }] : [];
        });
        // Mostly hidden: say nothing instead of guessing.
        if (points.length < 3 || points.length < inside.length * READABLE) return [];
        const isWrong = isBroken(detect, points);
        if (isWrong) wrongLimbs.push(limb);
        return [isWrong];
      });
      return verdicts.length === 0 ? null : verdicts.includes(true);
    };
    for (const check of checks) {
      wrongLimbs = [];
      const verdict = wrong(check);
      if (verdict === null) result.unseen.push(check.id);
      if (!verdict) continue;
      result.found.push(check.id);
      const signal = check.detect.by === "signal" ? (check.detect.shows ?? check.detect.signal) : mainSignal;
      // Depth and speed belong to every arm or leg that did the rep, also one seen too badly to judge.
      const moved = SIDES.filter((limb) => limb === side || (!rule?.alternating && lastActive[limb] >= from));
      const limbs = check.detect.by === "signal" ? wrongLimbs : moved;
      // A mistake seen during the rep was already drawn while it happened.
      const isNews = (drawnAt.get(check.id) ?? -Infinity) < from;
      const lines = signal && isNews ? mergeLines(...limbs.map((limb) => linesOf(signal, limb))) : [];
      point(check.id, lines, now, (streak[check.id] ?? 0) + 1, !isNews ? 0 : streak[check.id] ? AGAIN_MS : TEXT_MS);
    }
    return result;
  }

  /** Looks for mistakes in the running rep, so the person can still correct it. */
  function watchForm(frame: Frame) {
    const t = frame.t;
    for (const side of isReps ? SIDES : [near]) {
      const running = isReps ? counters[side].current() : { from: t - DRIFT_MS, half: "out" as const, halfFrom: t - DRIFT_MS };
      if (!running) continue;
      lastActive[side] = t;
      const isEffort = running.half === (rule?.effort === "toStart" ? "back" : "out");
      const begin = samples.find((s) => s.t >= running.from)?.hip;
      const hip = samples.at(-1)?.hip;
      if (isReps && begin && hip && Math.abs(begin.x - hip.x) > WALKED * restTorso()) continue;
      // The badly seen far side is judged only while it works alone.
      if (!seesBothSides && side !== near && counters[near].current()) continue;

      for (const { id, detect } of checks) {
        if (untrusted.has(id) || detect.by !== "signal" || (detect.during && (detect.during === "effort") !== isEffort)) continue;
        const from = Math.max(startedAt, detect.during ? running.halfFrom : running.from);
        if (!canCompare(detect, side, from)) continue;
        for (const limb of isReps && detect.limb !== "support" ? [side] : limbsOf(detect, side, from)) {
          const key = `${id} ${limb}`;
          const values = samples.flatMap((s) => {
            const value = s.t >= from && isInZone(detect, s, side) ? s.values[limb][detect.signal] : null;
            return typeof value === "number" ? [value] : [];
          });
          const latest = samples.at(-1);
          const isSeen = latest && isInZone(detect, latest, side) && typeof latest.values[limb][detect.signal] === "number";
          if (!isSeen || !isBrokenNow(detect, values)) {
            broken.delete(key);
            continue;
          }
          const state = broken.get(key) ?? { since: t, frames: 0 };
          state.frames += 1;
          broken.set(key, state);
          if (state.frames < 3 || t - state.since < rules.minLiveMs) continue;
          // Without reps "again" means that it simply goes on.
          drawnAt.set(id, t);
          const repeats = isReps ? (streak[id] ?? 0) + 1 : t - state.since >= rules.repsBeforeCue * UNIT_MS ? rules.repsBeforeCue : 1;
          point(id, linesOf(detect.shows ?? detect.signal, limb), t, repeats);
        }
      }
    }
  }

  function count(rep: Rep, side: Side) {
    const at = (t: number) => samples.find((s) => s.t >= t)?.hip;
    const [started, ended] = [at(rep.from), at(rep.to)];
    if (started && ended && Math.hypot(started.x - ended.x, started.y - ended.y) > WALKED * restTorso()) return;
    const last = reps.at(-1);
    // Both arms or legs of the same rep finish together; that is one rep.
    if (last && !rule?.alternating) {
      const shared = Math.min(last.to, rep.to) - Math.max(last.from, rep.from);
      if (shared > 0.4 * Math.min(last.to - last.from, rep.to - rep.from)) return;
    }
    reps.push({ ...rep, side });
    const during = samples.filter((s) => s.t >= rep.from && s.t <= rep.to);
    const sizes = during.flatMap((s) => {
      const value = instruction.angle ? s.values[side][instruction.angle] : null;
      return typeof value === "number" ? [value] : [];
    });
    // A joint hidden at the turn would show a range that is far too small.
    if (sizes.length > 0 && sizes.length >= during.length * READABLE) angles.push({ low: Math.min(...sizes), high: Math.max(...sizes) });
    const seen = judge(rep.from, rep.to, side, rep);
    units.push(seen);
    framesInSet = { ...frames };
    follow(seen, now);
  }

  /** Some people begin at once. Then the moments nearest to the start of the rep are the resting pose. */
  function startedWithoutWaiting(frame: Frame, waited: number): Frame[] | null {
    early = [...early.filter((before) => frame.t - before.t <= NO_WAIT_MS), frame];
    if (waited < NO_WAIT_MS || !isReps || rule?.relative) return null;
    const direction = directionOf(frame);
    if (direction !== null) stand(direction, frame);
    // Signed measures need to know where the person looks.
    scene.forward = facing(turned(frame), near);
    const moves = early.flatMap((before) => {
      const p = progress(turned(before), near);
      return p === null ? [] : [{ before, p }];
    });
    const low = Math.min(...moves.map(({ p }) => p));
    const size = Math.max(...moves.map(({ p }) => p)) - low;
    // Bodies, machines and camera places differ, so the start is where this person's own movement begins.
    if (size < rules.countFrom || Math.abs(low) > OWN_START) return null;
    const atStart = moves.filter(({ p }) => p <= low + rules.endZone * size).map(({ before }) => before);
    return atStart.length >= rules.calibrationFrames ? atStart : null;
  }

  const turned = (frame: Frame): Frame => turnFrame(frame, turn, scale ?? undefined);

  /** Remembers from where the phone sees the person, and what can be judged from there. */
  function stand(direction: number, frame: Frame) {
    const from = placeOf(direction);
    const isOwn = isOwnDirection(instruction.view, direction);
    place = from;
    turn = isOwn ? 0 : turnNeeded(direction, instruction.view);
    scale = turn === 0 ? null : perMetre(frame);
    seesBothSides = isOwn ? instruction.view !== "side" && instruction.view !== "diagonal" : from === "front" || from === "back";
    untrusted = new Set(isOwn ? [] : checks.filter(({ id }) => !trustsFrom(instruction, id, from)).map(({ id }) => id));
  }

  /** The person turned around in the middle of the set: go on from the new side. */
  function followTurns(frame: Frame) {
    const now = directionOf(frame, ["hip"]);
    if (now === null || hipsAtStart === null) return;
    const away = ((now - hipsAtStart + 540) % 360) - 180;
    if (Math.abs(away) < TURNED) {
      turnedSince = null;
      return;
    }
    turnedSince ??= frame.t;
    if (frame.t - turnedSince < TURNED_MS) return;
    turnedSince = null;
    hipsAtStart = now;
    stand(directionOf(frame) ?? now, frame);
  }

  function waitForStillness(frame: Frame) {
    near = nearSide(frame);
    const far = otherSide(near);
    // Walking up to the place does not count as waiting.
    waitingSince = sees(frame, near, needed) || sees(frame, far, needed) ? (waitingSince ?? frame.t) : null;
    const waited = waitingSince === null ? 0 : frame.t - waitingSince;
    if (waitingSince === null || (waited < STRICT_MS && !isInPicture(frame, near))) {
      badSince ??= frame.t;
      status = waitingSince === null && frame.t - badSince > BAD_PLACE_MS ? "move" : "step_back";
      still = [];
      return;
    }
    badSince = null;
    const seen = directionOf(frame);
    if (seen !== null && waited < TURN_MS && !isOwnDirection(instruction.view, seen) && !canCountFrom(instruction, placeOf(seen))) {
      status = "move";
      still = [];
      return;
    }
    status = "hold_still";
    const torso = Math.max(0.05, Math.hypot(
      frame.points[11].x - frame.points[23].x,
      frame.points[11].y - frame.points[23].y,
    ));
    const moved = (before: Frame) =>
      needed.some((landmark) => {
        const [a, b] = [pointOf(frame, landmark, near), pointOf(before, landmark, near)];
        return a && b ? Math.hypot(a.x - b.x, a.y - b.y) / torso > STILL : false;
      });
    while (still[0] && moved(still[0])) still.shift();
    still.push(frame);
    const isStill = frame.t - still[0].t >= rules.calibrationSeconds * 1000 && still.length >= rules.calibrationFrames;
    const rest = isStill ? still : startedWithoutWaiting(frame, waited);
    if (!rest) return;

    const resting = averageFrame(rest);
    // Where the phone really stands decides what can be judged. Unknown: trust the recommended place.
    const direction = directionOf(resting);
    if (direction !== null) stand(direction, resting);
    hipsAtStart = directionOf(resting, ["hip"]);
    scene.rest = turned(resting);
    scene.forward = facing(scene.rest, near);
    for (const side of SIDES) restValue[side] = rule ? (measure(rule.signal, scene.rest, side, scene) ?? 0) : 0;
    phase = "running";
    status = "begin";
    startedAt = lastMovement = unitStart = frame.t;
    frames = { all: 0, readable: 0 };
  }

  /** Someone else walked in, or the model jumped to another person. */
  function isSamePerson(frame: Frame): boolean {
    if (!previous || frame.t - previous.t > 400) return true;
    const [a, b] = [pointOf(frame, "hip", near), pointOf(previous, "hip", near)];
    return !a || !b || Math.hypot(a.x - b.x, a.y - b.y) < 0.8 * restTorso();
  }

  function watchReps(frame: Frame) {
    const far = otherSide(near);
    for (const side of usesBothSides ? [near] : [near, far]) {
      const p = progress(frame, side);
      if (p === null) continue;
      const rep = counters[side].push(frame.t, p);
      // Standing still half way, as after the last deadlift, is not movement either.
      if (Math.abs(p - movedTo[side]) > MOVED) {
        movedTo[side] = p;
        lastMovement = frame.t;
      }
      if (!rep) continue;
      lastMovement = frame.t;
      if (rep === "short") {
        // Shrugs and similar movements are so small that a short one looks like noise.
        if (side === near && !rule?.relative) {
          shortInARow += 1;
          shortLinesUntil = frame.t + TEXT_MS;
        }
        continue;
      }
      shortInARow = 0;
      if (side === near || seesBothSides) count(rep, side);
      else pending = { rep, side, at: frame.t };
    }
    if (pending && frame.t - pending.at >= FAR_SIDE_MS) {
      count(pending.rep, pending.side);
      pending = null;
    }
    const isDone = plannedReps > 0 && reps.length >= plannedReps;
    if (reps.length > 0 && frame.t - lastMovement > (isDone ? DONE_MS : IDLE_MS)) phase = "ended";
  }

  function watchSeconds(frame: Frame) {
    const tilt = measure("torso_tilt", frame, near, scene);
    const restTilt = measure("torso_tilt", scene.rest!, near, scene);
    const value = hold ? measure(hold.signal, frame, near, scene) : null;
    const spare = hold ? (hold.max - hold.min) * 0.75 : 0;
    const left =
      (tilt !== null && restTilt !== null && Math.abs(tilt - restTilt) > LEFT_POSE_TILT) ||
      (hold !== null && value !== null && (value < hold.min - spare || value > hold.max + spare));
    const inside = !left && (!hold || (value !== null && value >= hold.min && value <= hold.max));
    if (inside && previous) heldMs += Math.min(400, frame.t - previous.t);

    if (left) {
      outOfPoseSince ??= frame.t;
      if (frame.t - outOfPoseSince >= LEFT_POSE_MS) phase = "ended";
      unitStart = frame.t;
      return;
    }
    outOfPoseSince = null;
    if (frame.t - unitStart >= UNIT_MS) {
      const seen = judge(unitStart, frame.t, near, null);
      units.push(seen);
      framesInSet = { ...frames };
      follow(seen, frame.t);
      unitStart = frame.t;
    }
  }

  /** Drawn where the camera sees it, measured as the rules see it. */
  function readPose({ points }: Frame, frame: Frame): LivePose {
    const shownAngle = instruction.angle;
    const def = shownAngle ? (SIGNALS[shownAngle] as SignalDef) : null;
    if (!shownAngle || def?.kind !== "angle") return { points, main: null };
    const far = otherSide(near);
    // With one arm or leg at a time the number follows the one that moves.
    const moving = lastActive[far] > lastActive[near] ? far : near;
    const side = [moving, otherSide(moving)].find((s) => measure(shownAngle, frame, s, scene) !== null);
    const degrees = side ? measure(shownAngle, frame, side, scene) : null;
    if (!side || degrees === null) return { points, main: null };
    const [a, b, c] = [def.a, def.b, def.c].map((landmark) => indexOf(landmark, side));
    return { points, main: { a, b, c, degrees, progress: phase === "running" ? (progress(frame, side) ?? 0) : 0 } };
  }

  const state = (): LiveState => {
    for (const [id, mark] of shown) if (mark.textUntil < now && mark.linesUntil < now) shown.delete(id);
    const tooShort = shortInARow >= rules.repsBeforeCue;
    const red = [...shown.values()].filter((mark) => mark.linesUntil >= now).map((mark) => mark.lines);
    if (tooShort && mainSignal && shortLinesUntil >= now) red.push(linesOf(mainSignal, near));
    const recent = [...shown].filter(([, mark]) => mark.textUntil >= now).map(([id]) => id);
    return {
      phase,
      status,
      reps: reps.length,
      seconds: phase === "waiting" ? 0 : Math.round(isReps ? (now - startedAt) / 1000 : heldMs / 1000),
      fault: recent.sort(worstFirst)[0] ?? null,
      lines: mergeLines(...red),
      cue,
      cueCount,
      praiseCount,
      praise: praiseCount > 0 && recent.length === 0 && now - praisedAt < PRAISE_MS,
      tooShort,
      repSeconds: reps.length > 0 ? Math.round((reps.at(-1)!.to - reps.at(-1)!.from) / 100) / 10 : null,
      checking: place === null ? null : { from: place, can: checks.length - untrusted.size, all: checks.length },
    };
  };

  return {
    /** What to draw over the picture that was pushed last. */
    pose: (): LivePose | null => pose,

    push(raw: Frame | null, t: number): LiveState {
      if (phase === "ended") return state();
      now = t;
      const picture = raw ? tracker.push(raw) : null;
      if (!raw) tracker.reset();
      if (picture && phase === "running") followTurns(picture);
      const frame = picture && phase === "running" ? turned(picture) : picture;
      pose = picture && frame && readPose(picture, frame);

      if (phase === "waiting") {
        if (frame) waitForStillness(frame);
        else {
          badSince ??= t;
          status = t - badSince > BAD_PLACE_MS ? "move" : "step_back";
          still = [];
        }
        if (phase === "waiting") return state();
        lastReadable = t;
        previous = frame && turned(frame);
        return state();
      }

      const far = otherSide(near);
      const readable =
        frame !== null && (sees(frame, near, needed) || sees(frame, far, needed)) && isSamePerson(frame);
      frames.all += 1;
      if (!readable) {
        if (t - lastReadable > 1_000) status = t - lastReadable > LOST_MS ? "move" : "lost";
        if (t - lastReadable > GONE_MS) phase = "ended";
        return state();
      }
      frames.readable += 1;
      lastReadable = t;
      status = t - startedAt < 2_500 && reps.length === 0 ? "begin" : null;

      const values = { left: {}, right: {} } as Record<Side, Values>;
      for (const side of SIDES) {
        for (const signal of instruction.signals) values[side][signal] = measure(signal, frame, side, scene);
      }
      const shared = usesBothSides ? progress(frame, near) : null;
      samples.push({
        t,
        hip: pointOf(frame, "hip", near),
        values,
        progress: usesBothSides ? { left: shared, right: shared } : { left: progress(frame, "left"), right: progress(frame, "right") },
      });
      if (t - samples[0].t > 35_000) samples = samples.filter((s) => t - s.t <= 30_000);

      if (isReps) watchReps(frame);
      else watchSeconds(frame);
      if (phase === "running" && outOfPoseSince === null) watchForm(frame);
      previous = frame;
      return state();
    },

    /** Ends the set and returns the result. Checks the camera could rarely judge move to `notChecked`. */
    finish(): SetResult {
      if (pending) count(pending.rep, pending.side);
      pending = null;
      phase = "ended";
      const judged = checks.filter(
        ({ id }) => units.length === 0 || units.filter((u) => u.unseen.includes(id)).length <= units.length / 2,
      );
      const hidden = checks.filter((check) => !judged.includes(check)).map(({ id }) => id);
      const round = (ms: number) => Math.round(ms / 100) / 10;
      const joint = instruction.angle && JOINT_OF[instruction.angle];
      const out = reps.map((r) => r.turnFrom - r.from);
      const back = reps.map((r) => r.to - r.turnTo);
      const [effort, ret] = rule?.effort === "toStart" ? [back, out] : [out, back];
      // Walking back to the phone after the last rep is not part of the set.
      const seconds = reps.length > 0 ? (reps.at(-1)!.to - reps[0].from) / 1000 : heldMs / 1000;
      return summarizeSet(
        { ...instruction, checks: judged, notChecked: [...instruction.notChecked, ...hidden] },
        {
          units: units.map((u) => u.found),
          seconds: Math.round(seconds),
          angle: joint && angles.length > 0
            ? { joint, low: Math.round(median(angles.map((a) => a.low))), high: Math.round(median(angles.map((a) => a.high))) }
            : null,
          tempo: reps.length > 0 ? { effort: round(median(effort)), return: round(median(ret)) } : null,
          visibility: framesInSet.all ? Math.round((framesInSet.readable / framesInSet.all) * 100) / 100 : 0,
        },
      );
    },
  };
}

export type SetAnalyser = ReturnType<typeof createSetAnalyser>;
