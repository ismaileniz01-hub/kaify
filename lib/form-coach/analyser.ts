import { averageFrame, createSmoother, facing, indexOf, measure, nearSide, pointOf, SIDES, type Frame, type Point, type Scene, type Side } from "./frame";
import { SESSION_RULES, landmarksOf, type Check, type Instruction } from "./instruction";
import { createRepCounter, type Rep } from "./rep-counter";
import { summarizeSet } from "./result";
import type { Detection, IssueId, Limit, SetResult, SignalId } from "./types";

export type LiveStatus = "step_back" | "hold_still" | "begin" | "lost" | null;

/** What the screen shows while a set is running. Only codes and numbers. */
export type LiveState = {
  phase: "waiting" | "running" | "ended";
  status: LiveStatus;
  reps: number;
  seconds: number;
  /** The correction to show now, and a number that changes each time it must be spoken again. */
  cue: IssueId | null;
  cueCount: number;
  /** The last movements were too short to count as reps. */
  tooShort: boolean;
};

type Values = Partial<Record<SignalId, number | null>>;
type Sample = { t: number; hip: Point | null; values: Record<Side, Values> };
type Seen = { found: IssueId[]; unseen: IssueId[] };

/** After this long without all points, the set may start with the points it cannot do without. */
const STRICT_MS = 8_000;
/** A still body moves less than this, in torso lengths. */
const STILL = 0.05;
/** The set ends by itself after this long without the person or without a movement. */
const GONE_MS = 5_000;
const IDLE_MS = 10_000;
/** Rep progress must change by this much to count as movement. */
const MOVED = 0.2;
const LEFT_POSE_MS = 2_000;
/** Turning or standing up by this many degrees ends an exercise that has no reps. */
const LEFT_POSE_TILT = 35;
/** Wait this long for the clearly visible side before trusting the far side. */
const FAR_SIDE_MS = 500;
const UNIT_MS = 1_000;
/** Pictures per second needed to judge speed. */
const MIN_FPS = 8;
/** Without reps, a drift such as the head dropping is judged over this much time. */
const DRIFT_MS = 5_000;
/** Ending a "rep" this far from where it began, in torso lengths, is walking. */
const WALKED = 0.6;

const isOutside = (limit: Limit, value: number): boolean => {
  if ("below" in limit) return value < limit.below;
  if ("above" in limit) return value > limit.above;
  return value < limit.outside[0] || value > limit.outside[1];
};

/** Turns one measurement over time into values that can be compared with a limit. */
function trace(measureAs: Extract<Detection, { by: "signal" }>["measure"], values: number[]): number[] {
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

/** True when the limit is broken without interruption for long enough to be more than noise. */
function isBroken(
  detect: Extract<Detection, { by: "signal" }>,
  points: Array<{ t: number; value: number }>,
): boolean {
  const { limit } = detect;
  // "Never got far enough" is only known at the end: the whole stretch has to stay below.
  if (detect.measure === "range" && "below" in limit) {
    return isOutside(limit, trace("range", points.map((p) => p.value)).at(-1) ?? 0);
  }
  if ((detect.measure === "max" && "below" in limit) || (detect.measure === "min" && "above" in limit)) {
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

/** Watches one set. Feed it every analysed picture, or null when nobody was found. */
export function createSetAnalyser(instruction: Instruction) {
  const { rep: rule, hold, checks } = instruction;
  const rules = SESSION_RULES;
  const isReps = instruction.mode === "reps" && rule !== null;
  const mainSignal = rule?.signal ?? hold?.signal ?? null;
  const needed = [...new Set([...(mainSignal ? landmarksOf(mainSignal) : []), "shoulder" as const, "hip" as const])];
  // A missing pair such as both ankles must not stop a one-sided exercise for ever.
  const allPoints = [...new Set([...needed, ...instruction.landmarks])];

  // The distance between both hands is one number for the whole body, not one per side.
  const usesBothSides = mainSignal !== null && landmarksOf(mainSignal).some((landmark) => landmark.startsWith("left"));

  const smoother = createSmoother();
  const counters = { left: createRepCounter(), right: createRepCounter() };
  const scene: Scene = { view: instruction.view, rest: null, forward: 1 };
  const restValue: Record<Side, number> = { left: 0, right: 0 };
  const movedTo: Record<Side, number> = { left: 0, right: 0 };

  let phase: LiveState["phase"] = "waiting";
  let status: LiveStatus = "step_back";
  let near: Side = "left";
  let waitingSince: number | null = null;
  let still: Frame[] = [];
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
  let pending: { rep: Rep; side: Side; at: number } | null = null;
  let streak: Partial<Record<IssueId, number>> = {};
  let cue: IssueId | null = null;
  let cueCount = 0;
  let lastCueAt = -Infinity;
  let shortInARow = 0;

  const restTorso = (): number => {
    const [shoulder, hip] = [scene.rest!.points[indexOf("shoulder", near)], scene.rest!.points[indexOf("hip", near)]];
    return Math.max(0.05, Math.hypot(shoulder.x - hip.x, shoulder.y - hip.y));
  };
  const sees = (frame: Frame, side: Side, points: readonly (typeof allPoints)[number][]) =>
    points.every((landmark) => pointOf(frame, landmark, side) !== null);

  const progress = (frame: Frame, side: Side): number | null => {
    if (!rule) return null;
    const value = measure(rule.signal, frame, side, scene);
    if (value === null) return null;
    const relative = rule.relative ? value - restValue[side] : value;
    return (relative - rule.start) / (rule.turn - rule.start);
  };

  function speak(seen: IssueId[], at: number) {
    const next: typeof streak = {};
    for (const id of seen) next[id] = (streak[id] ?? 0) + 1;
    streak = next;
    const severityOf = (id: IssueId) => checks.find((check) => check.id === id)?.severity;
    const urgent = seen.find((id) => severityOf(id) === "stop");
    const repeated = seen.find((id) => severityOf(id) === "fix" && next[id]! >= rules.repsBeforeCue);
    const quietLongEnough = at - lastCueAt >= rules.secondsBetweenCues * 1000;
    if (urgent || (repeated && quietLongEnough)) {
      cue = urgent ?? repeated!;
      cueCount += 1;
      lastCueAt = at;
    } else if (cue && !seen.includes(cue)) {
      cue = null;
    }
  }

  /** Judges one rep or one second against every check. */
  function judge(from: number, to: number, side: Side, rep: Rep | null): Seen {
    const result: Seen = { found: [], unseen: [] };
    const toStart = rule?.effort === "toStart";
    const halves = rep && {
      out: [rep.from, rep.turnFrom] as const,
      back: [rep.turnTo, rep.to] as const,
    };
    const effort = halves && (toStart ? halves.back : halves.out);
    const ret = halves && (toStart ? halves.out : halves.back);

    const wrong = ({ detect }: Check): boolean | null => {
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
      const drift = !rep && detect.measure === "range";
      const [a, b] =
        detect.during && effort && ret
          ? detect.during === "effort" ? effort : ret
          : [drift ? to - DRIFT_MS : from, to];
      const limb: Side = detect.limb === "support" ? (side === "left" ? "right" : "left") : side;
      const inside = samples.filter((s) => s.t >= a && s.t <= b);
      const points = inside.flatMap((s) => {
        const value = s.values[limb][detect.signal];
        return typeof value === "number" ? [{ t: s.t, value }] : [];
      });
      // Mostly hidden: say nothing instead of guessing.
      if (points.length < 3 || points.length < inside.length * 0.6) return null;
      return isBroken(detect, points);
    };
    for (const check of checks) {
      const verdict = wrong(check);
      if (verdict === null) result.unseen.push(check.id);
      else if (verdict) result.found.push(check.id);
    }
    return result;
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
    const seen = judge(rep.from, rep.to, side, rep);
    units.push(seen);
    framesInSet = { ...frames };
    speak(seen.found, rep.to);
  }

  function waitForStillness(frame: Frame) {
    waitingSince ??= frame.t;
    near = nearSide(frame);
    const far: Side = near === "left" ? "right" : "left";
    const strict = frame.t - waitingSince < STRICT_MS;
    const visible = sees(frame, near, strict ? allPoints : needed) || (!strict && sees(frame, far, needed));
    if (!visible) {
      status = "step_back";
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
    if (still[0] && moved(still[0])) still = [];
    still.push(frame);
    if (frame.t - still[0].t < rules.calibrationSeconds * 1000 || still.length < rules.calibrationFrames) return;

    scene.rest = averageFrame(still);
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
    const far: Side = near === "left" ? "right" : "left";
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
        if (side === near && !rule?.relative) shortInARow += 1;
        continue;
      }
      shortInARow = 0;
      if (side === near || instruction.view !== "side") count(rep, side);
      else pending = { rep, side, at: frame.t };
    }
    if (pending && frame.t - pending.at >= FAR_SIDE_MS) {
      count(pending.rep, pending.side);
      pending = null;
    }
    if (reps.length > 0 && frame.t - lastMovement > IDLE_MS) phase = "ended";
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
      speak(seen.found, frame.t);
      unitStart = frame.t;
    }
  }

  const state = (): LiveState => ({
    phase,
    status,
    reps: reps.length,
    seconds: phase === "waiting" ? 0 : Math.round(isReps ? (now - startedAt) / 1000 : heldMs / 1000),
    cue,
    cueCount,
    tooShort: shortInARow >= rules.repsBeforeCue,
  });

  return {
    push(raw: Frame | null, t: number): LiveState {
      if (phase === "ended") return state();
      now = t;
      const frame = raw ? smoother.push(raw) : null;
      if (!raw) smoother.reset();

      if (phase === "waiting") {
        if (frame) waitForStillness(frame);
        else {
          status = "step_back";
          still = [];
        }
        if (phase === "waiting") return state();
        lastReadable = t;
        previous = frame;
        return state();
      }

      const far: Side = near === "left" ? "right" : "left";
      const readable =
        frame !== null && (sees(frame, near, needed) || sees(frame, far, needed)) && isSamePerson(frame);
      frames.all += 1;
      if (!readable) {
        if (t - lastReadable > 1_000) status = "lost";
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
      samples.push({ t, hip: pointOf(frame, "hip", near), values });
      if (t - samples[0].t > 35_000) samples = samples.filter((s) => t - s.t <= 30_000);

      if (isReps) watchReps(frame);
      else watchSeconds(frame);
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
      const median = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;
      const round = (ms: number) => Math.round(ms / 100) / 10;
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
          tempo: reps.length > 0 ? { effort: round(median(effort)), return: round(median(ret)) } : null,
          visibility: framesInSet.all ? Math.round((framesInSet.readable / framesInSet.all) * 100) / 100 : 0,
        },
      );
    },
  };
}

export type SetAnalyser = ReturnType<typeof createSetAnalyser>;
