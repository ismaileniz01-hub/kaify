import { describe, expect, it } from "vitest";
import { createSetAnalyser, type LiveState } from "@/lib/form-coach/analyser";
import { linesOf } from "@/lib/form-coach/body-lines";
import { EXERCISES } from "@/lib/form-coach/exercises";
import type { Frame, Point } from "@/lib/form-coach/frame";
import { getInstruction, type Instruction } from "@/lib/form-coach/instruction";
import { createRepCounter } from "@/lib/form-coach/rep-counter";

/** A stick figure seen by the camera. Angles in degrees, 0 = up, positive = forward (to the right). */
type Pose = { torso?: number; upperArm?: number; forearm?: number; hand?: number; thigh?: number; shin?: number; hipLift?: number; x?: number };
const FPS = 15;
const rad = (degrees: number) => (degrees * Math.PI) / 180;
const from = (p: { x: number; y: number }, angle: number, length: number) => ({
  x: p.x + Math.sin(rad(angle)) * length,
  y: p.y + Math.cos(rad(angle)) * length,
});

let seed = 1;
const noise = (size: number) => {
  seed = (seed * 16807) % 2147483647;
  return (seed / 2147483647 - 0.5) * 2 * size;
};

/** Side view: the left side is near. Front view: `front` mirrors the arms and legs. */
function figure(pose: Pose | { left: Pose; right: Pose }, t: number, front = false, jitter = 0.002): Frame {
  const bySide = "left" in pose ? pose : { left: pose, right: pose };
  const points: Point[] = Array.from({ length: 35 }, () => ({ x: 0.5, y: 0.5, z: 0, v: 0.9 }));
  for (const side of ["left", "right"] as const) {
    const p = { torso: 0, upperArm: 178, forearm: 178, thigh: 0, shin: 0, hipLift: 0, x: 0.5, ...bySide[side] };
    // The person faces the camera in front view, so their left is on the right of the picture.
    const out = front ? (side === "left" ? 1 : -1) : 1;
    const ankle = { x: p.x + (front ? out * 0.06 : 0), y: 0.1 };
    const knee = from(ankle, out * p.shin, 0.2);
    const hipRaw = from(knee, out * p.thigh, 0.2);
    const hip = { x: hipRaw.x, y: hipRaw.y + p.hipLift };
    const chest = from(hip, front ? 0 : p.torso, 0.25);
    const shoulder = front ? { x: chest.x + out * 0.03, y: chest.y } : chest;
    const elbow = from(shoulder, out * p.upperArm, 0.14);
    const wrist = from(elbow, out * p.forearm, 0.13);
    const hand = from(wrist, out * (p.hand ?? p.forearm), 0.04);
    const ear = from(shoulder, front ? 0 : p.torso, 0.08);
    const heel = { x: ankle.x - (front ? 0 : 0.02), y: 0.08 };
    const toe = { x: ankle.x + (front ? out * 0.01 : 0.06), y: 0.08 };
    const list = { ear, shoulder, elbow, wrist, hand, hip, knee, ankle, heel, toe };
    const index = { ear: 7, shoulder: 11, elbow: 13, wrist: 15, hand: 33, hip: 23, knee: 25, ankle: 27, heel: 29, toe: 31 };
    for (const [name, at] of Object.entries(list)) {
      const i = index[name as keyof typeof index] + (side === "right" ? 1 : 0);
      points[i] = { x: at.x + noise(jitter), y: at.y + noise(jitter), z: 0, v: side === "left" || front ? 0.95 : 0.3 };
    }
  }
  points[0] = { ...points[7], x: points[7].x + (front ? 0 : 0.04) };
  return { t, points, world: points.map((p) => ({ ...p })) };
}

const instructionOf = (key: string) => getInstruction(key) as Instruction;
/** 0 → 1 → 0 with a smooth start and stop. */
const wave = (phase: number) => (1 - Math.cos(2 * Math.PI * phase)) / 2;
const mix = (a: number, b: number, p: number) => a + (b - a) * p;

function run(
  key: string,
  at: (seconds: number) => Frame | null | ((t: number) => Frame),
  seconds: number,
) {
  const analyser = createSetAnalyser(instructionOf(key));
  const states: LiveState[] = [];
  for (let i = 0; i < seconds * FPS; i += 1) {
    const t = (i * 1000) / FPS;
    const made = at(t / 1000);
    states.push(analyser.push(typeof made === "function" ? made(t) : made, t));
  }
  return { states, last: states[states.length - 1], result: analyser.finish() };
}

/** Three quiet seconds, then `reps` movements of `length` seconds. */
const set = (reps: number, length: number, pose: (p: number) => Parameters<typeof figure>[0], front = false) =>
  (s: number) => (t: number) => {
    const phase = (s - 3) / length;
    return figure(pose(phase < 0 || phase >= reps ? 0 : wave(phase % 1)), t, front);
  };

const curl = (p: number, extra: Pose = {}): Pose => ({ upperArm: 178, forearm: mix(170, 50, p), ...extra });

describe("live form check", () => {
  it("counts clean curls and praises them", () => {
    const { result, states } = run("gym.barbell_curl", set(8, 3, (p) => curl(p)), 30);
    expect(result.reps).toEqual({ counted: 8, clean: 8 });
    expect(result).toMatchObject({ score: 100, advice: "keep", issues: [] });
    expect(result.tempo!.return).toBeGreaterThan(0.8);
    expect(states.every(({ cue, fault, lines }) => cue === null && fault === null && lines.length === 0)).toBe(true);
    expect(result.marks).toEqual(Array(8).fill(true));
    expect(result.angle!.joint).toBe("elbow");
    expect(result.angle!.low).toBeGreaterThan(45);
    expect(result.angle!.low).toBeLessThan(60);
    expect(result.angle!.high).toBeGreaterThan(155);
  });

  it("says openly that it cannot judge the wrist of a curl", () => {
    const bent = (p: number): Pose => curl(p, { hand: mix(170, 50, p) - 70 });
    const { result } = run("gym.reverse_curl", set(6, 3, bent), 24);
    expect(result.issues.map(({ id }) => id)).not.toContain("wrist_bends");
    expect(result.notChecked).toContain("wrist_bends");
  });

  it("compares both arms only while both work", () => {
    const raise = (p: number): Pose => ({ upperArm: mix(172, 92, p), forearm: mix(172, 95, p) });
    const uneven = (left: number, right: number) =>
      run(
        "gym.upright_row",
        (s) => (t) => {
          const p = s < 3 || s >= 21 ? 0 : wave(((s - 3) / 3) % 1);
          const arm = (top: number): Pose => ({ upperArm: mix(172, top, p), forearm: mix(172, top - 110, p) });
          return figure({ left: arm(left), right: arm(right) }, t, true);
        },
        24,
      ).result.issues.map(({ id }) => id);
    expect(uneven(95, 140)).toContain("uneven_arms");
    expect(uneven(95, 97)).not.toContain("uneven_arms");
    const oneArm = run("gym.lateral_raise", (s) => (t) => set(6, 3, (p) => raise(p), true)(s)(t), 24);
    expect(oneArm.result.issues.map(({ id }) => id)).not.toContain("uneven_arms");
    const onlyLeft = run(
      "gym.lateral_raise",
      (s) => (t) => figure({ left: raise(s < 3 || s >= 21 ? 0 : wave(((s - 3) / 3) % 1)), right: raise(0) }, t, true),
      24,
    ).result;
    expect(onlyLeft.reps.counted).toBe(6);
    expect(onlyLeft.issues).toEqual([]);
  });

  it("counts from another place too, and judges only what it can see from there", () => {
    const fromTheFront = (frame: Frame): Frame => {
      for (const left of [11, 23]) {
        frame.world[left] = { ...frame.world[left], x: frame.world[left].x + 0.15 };
        frame.world[left + 1] = { ...frame.world[left + 1], x: frame.world[left + 1].x - 0.15 };
      }
      return frame;
    };
    const { states, result } = run(
      "gym.barbell_curl",
      (s) => (t) => fromTheFront(set(5, 3, (p) => curl(p, { torso: -22 * p }))(s - 9)(t)),
      30,
    );
    expect(states.every(({ status }) => status !== "move")).toBe(true);
    expect(result.reps.counted).toBe(5);
    expect(result.notChecked).toContain("torso_swings");
    expect(result.issues.map(({ id }) => id)).not.toContain("torso_swings");
  });

  it("shows the angle of the visible leg when the other one is hidden", () => {
    const analyser = createSetAnalyser(instructionOf("gym.barbell_squat"));
    const angleWithout = (hidden: number) => {
      const frame = figure({}, 0, true);
      frame.points[hidden] = { ...frame.points[hidden], v: 0.1 };
      analyser.push(null, 0);
      analyser.push(frame, 0);
      return analyser.pose()!.main;
    };
    expect(angleWithout(26)).toMatchObject({ a: 23, b: 25, c: 27 });
    expect(angleWithout(25)).toMatchObject({ a: 24, b: 26, c: 28 });
  });

  it("stays quiet at the first untidy rep and speaks gently when it comes back", () => {
    const { states } = run("gym.barbell_squat", set(5, 2, (p) => ({ shin: 18 * p, thigh: -40 * p, torso: 20 * p })), 16);
    const during = (rep: number) => states.filter(({ reps }) => reps === rep);
    expect(during(1).some(({ softLines }) => softLines.length > 0)).toBe(true);
    expect(during(0).every(({ lines, fault, cue }) => lines.length === 0 && fault === null && cue === null)).toBe(true);
    for (const rep of [2, 3, 4, 5]) expect(during(rep).some(({ softLines, fault }) => softLines.length > 0 && fault !== null), `rep ${rep}`).toBe(true);
    expect(states.every(({ lines, isFirm }) => lines.length === 0 && !isFirm)).toBe(true);
  });

  it("says nothing about one untidy rep in a good set", () => {
    const { states, result } = run(
      "gym.barbell_curl",
      (s) => (t) => set(8, 3, (p) => curl(p, { torso: s > 9 && s < 12 ? -22 * p : 0 }))(s)(t),
      30,
    );
    expect(states.some(({ softLines }) => softLines.length > 0)).toBe(true);
    expect(states.every(({ lines, fault, cueCount }) => lines.length === 0 && fault === null && cueCount === 0)).toBe(true);
    expect(result).toMatchObject({ reps: { counted: 8, clean: 8 }, issues: [] });
    // The row of clean reps begins anew after it.
    expect(states.at(-1)!.cleanInARow).toBe(5);
  });

  it("counts reps done before the start was recognised", () => {
    const { result } = run("home.bicep_curls", (s) => (t) => set(6, 2, (p) => curl(p))(s + 2.6)(t), 16);
    expect(result.reps.counted).toBeGreaterThanOrEqual(5);
  });

  it("waits for the person who begins this exercise", () => {
    const analyser = createSetAnalyser(instructionOf("home.bicep_curls"));
    const phases = Array.from({ length: 80 }, (_, i) => analyser.push(figure(curl(0), (i * 1000) / FPS), (i * 1000) / FPS, i > 50).phase);
    expect(phases.slice(0, 51).every((phase) => phase === "waiting")).toBe(true);
    expect(phases.at(-1)).toBe("running");
  });

  it("does not judge a rep in which somebody walked past", () => {
    const swinging = set(6, 3, (p) => curl(p, { torso: -22 * p }));
    const { result, states } = run(
      "gym.barbell_curl",
      (s) => (s > 3 && s % 3 > 0.4 && s % 3 < 0.8 ? null : (t: number) => swinging(s)(t)),
      24,
    );
    expect(result.reps.counted).toBeGreaterThanOrEqual(5);
    expect(result.issues).toEqual([]);
    expect(states.every(({ cueCount }) => cueCount === 0)).toBe(true);
  });

  it("keeps a rep of each mistake and the cleanest one to look at again", () => {
    const analyser = createSetAnalyser(instructionOf("gym.barbell_curl"));
    for (let i = 0; i < 24 * FPS; i += 1) {
      const t = (i * 1000) / FPS;
      analyser.push(set(6, 3, (p) => curl(p, { torso: t < 12_000 ? -22 * p : 0 }))(t / 1000)(t), t);
    }
    const takes = analyser.takes();
    expect(takes.map(({ issue }) => issue).sort()).toEqual([null, "torso_swings"].sort());
    expect(takes.find(({ issue }) => issue)!.lines.length).toBeGreaterThan(0);
    for (const { frames } of takes) expect(frames.length).toBeGreaterThan(20);
  });

  it("shows swinging at once and says so in the second rep", () => {
    const { result, states } = run("gym.barbell_curl", set(6, 3, (p) => curl(p, { torso: -22 * p })), 24);
    expect(result.reps.counted).toBe(6);
    expect(result.issues.map(({ id }) => id)).toContain("torso_swings");
    expect(states.find(({ softLines }) => softLines.length > 0)).toMatchObject({ reps: 0, fault: null, lines: [] });
    const shown = states.find(({ fault }) => fault !== null)!;
    expect(shown).toMatchObject({ fault: "torso_swings", reps: 1, isFirm: false, lines: [] });
    expect(shown.softLines).toEqual(linesOf("torso_tilt", "left"));
    expect(states.find(({ cue }) => cue !== null)).toMatchObject({ cue: "torso_swings", reps: 1 });
  });

  it("becomes firm when a correction changes nothing, and at once when the mistake is big", () => {
    const firmAt = (swing: number) =>
      run("gym.barbell_curl", set(8, 3, (p) => curl(p, { torso: -swing * p })), 30).states.find(({ lines, isFirm }) => isFirm && lines.length > 0)?.reps;
    expect(firmAt(22)).toBe(4);
    expect(firmAt(40)).toBe(1);
    expect(firmAt(6)).toBeUndefined();
  });

  it("notices when a mistake is gone and turns the body back to normal", () => {
    const { states, last } = run(
      "gym.barbell_curl",
      (s) => (t) => set(6, 3, (p) => curl(p, { torso: s < 12 ? -22 * p : 0 }))(s)(t),
      24,
    );
    expect(last.praiseCount).toBe(1);
    expect(states.find(({ praise }) => praise)).toMatchObject({ reps: 4, cue: null, fault: null, lines: [] });
    expect(last).toMatchObject({ fault: null, lines: [] });
  });

  it("keeps the wrong part coloured as long as the words about it are there", () => {
    const { states } = run("gym.barbell_curl", set(8, 3, (p) => curl(p, { torso: -30 * p })), 30);
    const told = states.filter(({ fault }) => fault !== null);
    expect(told.length).toBeGreaterThan(5);
    expect(told.every(({ lines, softLines }) => lines.length + softLines.length > 0)).toBe(true);
  });

  it("colours only the arm that is wrong", () => {
    const raise = (p: number, top: number): Pose => ({ upperArm: mix(172, top, p), forearm: mix(172, top, p) });
    const { states, result } = run(
      "gym.lateral_raise",
      (s) => (t) => {
        const p = s < 3 || s >= 21 ? 0 : wave(((s - 3) / 3) % 1);
        return figure({ left: raise(p, 92), right: raise(p, 55) }, t, true);
      },
      24,
    );
    const [, leftForearm] = linesOf("wrist_height", "left");
    const drawn = states.map(({ lines, softLines }) => [...lines, ...softLines]).filter((lines) => lines.some(([, to]) => to === 16));
    const isWholeArm = (lines: typeof drawn[number]) => linesOf("wrist_height", "right").every((line) => lines.some((one) => `${one}` === `${line}`));
    expect(drawn.filter(isWholeArm).length).toBeGreaterThan(5);
    for (const lines of drawn) expect(lines).not.toContainEqual(leftForearm);
    expect(result.reps.counted).toBe(6);
    expect(result.issues.map(({ id }) => id)).toContain("above_shoulder");
    expect(result.marks).toEqual(Array(6).fill(false));
  });

  it("notices arms that never straighten", () => {
    const { result } = run(
      "home.bicep_curls",
      (s) => (t) => figure(s < 3 ? curl(0) : curl(mix(0.28, 1, wave(((s - 3) / 3 + 0.5) % 1))), t),
      24,
    );
    expect(result.reps.counted).toBeGreaterThanOrEqual(5);
    expect(result.issues.map(({ id }) => id)).toContain("no_full_stretch");
  });

  it("notices weights that drop", () => {
    const { result } = run(
      "gym.barbell_curl",
      (s) => (t) => {
        const phase = s < 3 || s >= 18 ? 0 : ((s - 3) % 2.5) / 2.5;
        return figure(curl(phase < 0.7 ? wave(phase / 1.4) : wave(0.5 + Math.min(1, (phase - 0.7) / 0.16) / 2)), t);
      },
      21,
    );
    expect(result.issues.map(({ id }) => id)).toContain("drops_fast");
  });

  it("counts both arms as one rep and alternating arms separately", () => {
    const raise = (p: number): Pose => ({ upperArm: mix(172, 92, p), forearm: mix(172, 95, p) });
    expect(run("gym.lateral_raise", set(6, 3, raise, true), 24).result.reps.counted).toBe(6);
    const oneByOne = (s: number) => (t: number) => {
      const phase = s < 3 || s >= 21 ? 0 : (s - 3) / 3;
      const p = wave(phase % 1);
      const isLeft = Math.floor(phase) % 2 === 0;
      return figure({ left: raise(isLeft ? p : 0), right: raise(isLeft ? 0 : p) }, t, true);
    };
    expect(run("gym.lateral_raise", oneByOne, 24).result.reps.counted).toBe(6);
  });

  it("sees a lateral raise that goes too high", () => {
    const high = (p: number): Pose => ({ upperArm: mix(172, 60, p), forearm: mix(172, 60, p) });
    expect(run("gym.lateral_raise", set(6, 3, high, true), 24).result.issues.map(({ id }) => id)).toContain("above_shoulder");
  });

  it("tells a straight push-up from sagging hips", () => {
    // The body is a line from the feet (left) to the shoulders (right); the hands stay on the floor.
    const pushUp = (sag: number) => (p: number): Pose => ({
      shin: mix(72, 84, p), thigh: mix(72, 84, p), torso: mix(72, 84, p), hipLift: -sag,
      upperArm: mix(180, 250, p), forearm: mix(180, 165, p),
    });
    const clean = run("home.wide_grip_pushups", set(6, 3, pushUp(0)), 24).result;
    expect(clean.reps.counted).toBe(6);
    expect(clean.issues).toEqual([]);
    const sagging = run("home.wide_grip_pushups", set(6, 3, pushUp(0.16)), 24).result;
    expect(sagging.issues.map(({ id }) => id)).toContain("hips_sag");
    expect(sagging.reps.clean).toBe(0);
  });

  it("counts held seconds in a wall sit and ends when the person stands up", () => {
    const sit: Pose = { shin: 0, thigh: -88, torso: 0 };
    const { result, last } = run("home.wall_sit", (s) => (t) => figure(s < 23 ? sit : {}, t), 28);
    expect(last.phase).toBe("ended");
    expect(result.seconds).toBeGreaterThanOrEqual(19);
    expect(result.seconds).toBeLessThanOrEqual(22);
    expect(result.reps.counted).toBe(0);
  });

  it("does not count walking away as reps", () => {
    const walk = (s: number) => (t: number) => {
      if (s < 3) return figure({}, t);
      const p = wave(((s - 3) / 1.1) % 1);
      return figure({ x: 0.3 + (s - 3) * 0.2, thigh: -30 * p, shin: 35 * p }, t);
    };
    expect(run("gym.lunge", walk, 6).result.reps.counted).toBe(0);
  });

  it("waits for the person, reports when they are lost and ends the set", () => {
    const { states } = run(
      "gym.barbell_curl",
      (s) => (s < 1 || s > 14 ? null : (t) => set(3, 3, (p) => curl(p))(s - 1)(t)),
      22,
    );
    expect(states[0]).toMatchObject({ phase: "waiting", status: "step_back" });
    expect(states[2 * FPS]).toMatchObject({ phase: "waiting", status: "hold_still" });
    expect(states[16 * FPS]).toMatchObject({ status: "lost" });
    expect(states.at(-1)).toMatchObject({ phase: "ended", reps: 3 });
  });

  it("ends a set that stops half way, as a deadlift does when the person stays standing", () => {
    const pose = set(4, 3, (p) => curl(p));
    const { last, result } = run("gym.barbell_curl", (s) => (t) => (s > 16.5 ? figure(curl(1), t) : pose(s)(t)), 32);
    expect(last.phase).toBe("ended");
    expect(result.reps.counted).toBe(4);
  });

  it("explains why half reps are not counted", () => {
    const { last, result } = run("home.bicep_curls", set(4, 2.5, (p) => curl(p * 0.35)), 14);
    expect(last).toMatchObject({ tooShort: true, reps: 0 });
    expect(result.advice).toBe("not_enough_data");
  });

  it("gives no score when the person was hidden most of the time", () => {
    const { result } = run(
      "gym.barbell_curl",
      (s) => (t) => {
        const frame = set(6, 3, (p) => curl(p))(s)(t);
        // The wrist is readable in short moments only.
        if (s > 6 && s % 3 > 0.4) frame.points[15] = { ...frame.points[15], v: 0.2 };
        return frame;
      },
      24,
    );
    expect(result).toMatchObject({ score: null, advice: "not_enough_data" });
  });

  it("moves a check the camera could not see to notChecked", () => {
    const { result } = run(
      "gym.barbell_squat",
      (s) => (t) => {
        const p = s < 12 || s >= 27 ? 0 : wave(((s - 12) / 3) % 1);
        const frame = figure({ shin: 30 * p, thigh: -65 * p, torso: 35 * p }, t);
        for (const i of [29, 30, 31, 32]) frame.points[i] = { ...frame.points[i], v: 0.1 };
        return frame;
      },
      30,
    );
    expect(result.reps.counted).toBe(5);
    expect(result.notChecked).toContain("heels_lift");
    expect(result.issues.map(({ id }) => id)).not.toContain("heels_lift");
  });

  it.each(Object.keys(EXERCISES).filter((key) => EXERCISES[key].level !== "timer"))(
    "%s: standing still is never a rep",
    (key) => {
      const front = instructionOf(key).view !== "side";
      const { result, states } = run(key, () => (t) => figure({}, t, front, 0.004), 15);
      expect(states.some(({ tooShort, lines }) => tooShort || lines.length > 0)).toBe(false);
      expect(result.reps.counted).toBe(0);
      expect(result.issues).toEqual([]);
    },
  );
});

describe("rep counter", () => {
  const feed = (values: number[]) => {
    const counter = createRepCounter();
    return values.flatMap((p, i) => counter.push((i * 1000) / FPS, p) ?? []);
  };
  const reps = (count: number, length: number, low = 0, high = 1) =>
    Array.from({ length: count * length * FPS + FPS }, (_, i) =>
      mix(low, high, i < count * length * FPS ? wave((i / (length * FPS)) % 1) : 0));

  it("works when the camera reads the angles too small or too large", () => {
    expect(feed(reps(5, 2))).toHaveLength(5);
    expect(feed(reps(5, 2, 0.25, 0.9))).toHaveLength(5);
    expect(feed(reps(5, 2, -0.3, 1.4))).toHaveLength(5);
  });

  it("ignores small movements and a pause at the turn", () => {
    expect(feed(reps(5, 2, 0, 0.25))).toHaveLength(0);
    expect(feed(reps(5, 2, 0, 0.4))).toEqual(Array(5).fill("short"));
    const paused = [...Array(15).keys()].map((i) => i / 15)
      .concat(Array.from({ length: 45 }, (_, i) => 1 - 0.1 * wave((i / 15) % 1)))
      .concat([...Array(15).keys()].map((i) => 1 - i / 15), Array(10).fill(0));
    expect(feed(paused)).toHaveLength(1);
  });
});
