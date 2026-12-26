import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { toFrame, type Frame, type Point } from "@/lib/form-coach/frame";
import { createCoach } from "@/lib/form-judge/coach";
import { createHalves } from "@/lib/form-judge/halves";
import { bentArms, viewOf, wasLost, type Model, type Verdict } from "@/lib/form-judge/judge";
import { CHANNELS, hipsLead, STEPS } from "@/lib/form-judge/features";
import { armsStraight, measure, MEASURES } from "@/lib/form-judge/measures";
import { linesFor } from "@/lib/form-judge/lines";
import { EXTRAS, FAULTS, faultsOf, heightOf, MOVES, progressOf, READY, RULES, type MoveId } from "@/lib/form-judge/moves";
import { createNet } from "@/lib/form-judge/net";
import { createRecorder } from "@/lib/form-judge/recording";
import { createSession, placementOf, summarize } from "@/lib/form-judge/session";
import { createSwings } from "@/lib/form-judge/swings";
import { dropOf } from "@/lib/form-judge/tempo";
import { faultWords, reasonWords, wordsFor } from "@/lib/form-judge/text";

const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const model = (move: MoveId): Model => read(`lib/form-judge/models/${move}.json`);

const film = read("tests/helpers/form-judge/squat-set.json") as { aspect: number; times: number[]; points: string };
const numbers = new Int16Array(new Uint8Array(Buffer.from(film.points, "base64")).buffer);
const frames: Frame[] = film.times.map((t, f) => {
  const at = (i: number, k: number) => numbers[(f * 33 + i) * 7 + k] / 10_000;
  const points = (from: number) => Array.from({ length: 33 }, (_, i) => ({ x: at(i, from), y: at(i, from + 1), z: at(i, from + 2), visibility: at(i, 3) }));
  return toFrame(t, points(0), points(4), film.aspect);
});
const play = (move: MoveId, shown: Array<Frame | null> = frames) => {
  const session = createSession(model(move));
  shown.forEach((frame, i) => session.push(frame, film.times[i], film.aspect));
  return session.finish();
};

describe("form judge: finding reps", () => {
  const wave = (reps: number, high: number, to = 0) => {
    const swings = createSwings();
    const found = [];
    for (let t = 0; t <= reps * 2000 + 1500; t += 50) {
      const phase = Math.min(t / 2000, reps);
      found.push(swings.push(t, to + ((high - to) * (1 - Math.cos(2 * Math.PI * phase))) / 2));
    }
    return found.filter((swing) => swing !== null);
  };

  it("finds every rep once, also half ones", () => {
    expect(wave(5, 1)).toHaveLength(5);
    expect(wave(4, 0.45)).toHaveLength(4);
  });

  it("says how the feet stand before the first squat", () => {
    /** The first picture of the film turned to the camera, with the ankles so many shoulder widths apart. */
    const standing = (width: number) => frames.slice(0, 40).map((frame, i) => {
      const points = frame.points.map((_, k) => ({ ...frames[0].points[k] }));
      const [middle, shoulders] = [points[27].x, 0.1];
      [[11, 1], [12, -1], [27, width], [28, -width]].forEach(([k, side]) => {
        points[k].x = middle + (shoulders * side) / 2;
      });
      return { t: i * 50, points, world: frames[0].world.map((point) => ({ ...point, x: -point.z, z: point.x })) };
    });
    const last = (move: MoveId, width: number) => {
      const session = createSession(model(move));
      return standing(width).map((frame) => session.push(frame, frame.t, film.aspect)).at(-1)!.stance;
    };
    expect(last("squat", 0.4)).toBe("feet_narrow");
    expect(last("squat", 1.1)).toBe("right");
    expect(last("squat", 2)).toBe("feet_wide");
    expect(last("deadlift", 2)).toBeNull();
  });

  it("counts a deadlift when the person stands, also the last one that is never put down", () => {
    const lifts = (endsAtTop: boolean, rest: number) => {
      const swings = createSwings(undefined, endsAtTop);
      const found: Array<{ t: number; isHeld?: boolean }> = [];
      // Begins standing, goes down and up three times and stays up.
      for (let t = 0; t <= 3 * (2000 + rest) + 3000; t += 50) {
        const phase = t % (2000 + rest);
        const p = t > 3 * (2000 + rest) || phase > 2000 ? 1 : (1 + Math.cos((Math.PI * phase) / 1000)) / 2;
        const swing = swings.push(t, p);
        if (swing) found.push({ t, isHeld: swing.isHeld });
      }
      return found;
    };
    expect(lifts(false, 1500)).toHaveLength(2);
    const held = lifts(true, 1500);
    expect(held).toHaveLength(3);
    expect(held.every(({ isHeld }) => isHeld)).toBe(true);
    // Without a rest at the top the way down ends the rep, and only the last one is held.
    expect(lifts(true, 0).map(({ isHeld }) => Boolean(isHeld))).toEqual([false, false, true]);
  });

  it("leaves standing at the top out of both ways of a deadlift", () => {
    /** Up in 1 s, stands for a while and seems to grow a little there, as the size of the person is learned anew, then down in 1 s. */
    const lift = (stands: number) => {
      const swings = createSwings(undefined, true);
      const found = [];
      for (let t = 0; t <= 4000 + stands; t += 50) {
        const down = t - 2000 - stands;
        const p = t < 1000 ? 0 : t < 2000 ? (t - 1000) / 1000 : down < 0 ? 0.95 + (0.06 * (t - 2000)) / stands : Math.max(0, 1 - down / 1000);
        found.push(swings.push(t, p));
      }
      return found.filter((swing) => swing !== null)[0];
    };
    const rep = lift(1200);
    expect(rep.isHeld).toBeUndefined();
    // The highest moment within 0.6 s of arriving, not the highest of all, which is just before going back.
    expect(rep.top).toBeGreaterThanOrEqual(1900);
    expect(rep.top).toBeLessThanOrEqual(2600);
    expect(Math.abs(rep.leave! - 3200)).toBeLessThanOrEqual(100);
    // After a longer rest it is over while the person still stands.
    const held = lift(2500);
    expect(held.isHeld).toBe(true);
    expect(held.top).toBeLessThanOrEqual(2600);
  });

  it("goes on with a deadlift that could not be told at its top until the way down was seen", () => {
    const swings = createSwings(undefined, true);
    const found = [];
    // Up in 1 s, stands for 4 s, down in 1 s, twice. Nobody could tell the first one while the person stood.
    for (let t = 0; t <= 14_000; t += 50) {
      const phase = t % 7000;
      const p = phase < 1000 ? 0 : phase < 2000 ? (phase - 1000) / 1000 : phase < 6000 ? 1 : Math.max(0, 1 - (phase - 6000) / 1000);
      const swing = swings.push(t, p);
      if (!swing) continue;
      if (found.length === 0) swings.seeWayBack();
      found.push(swing);
    }
    expect(found.map(({ isHeld }) => Boolean(isHeld))).toEqual([true, false, true]);
    expect(Math.abs(found[1].from - found[0].from)).toBeLessThanOrEqual(100);
    expect(found[1].to).toBeGreaterThan(6000);
  });

  it("finds the top of a deadlift by the shoulders, not by how long the trunk looks", () => {
    const build = { torso: 0.5, arm: 0.6, leg: 0.8, scale: 0.4, sin: 0, cos: 1 };
    const at = (shoulder: number, hip: number): Frame => {
      const points = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, v: 1 }));
      [11, 12].forEach((i) => (points[i].y = shoulder));
      [23, 24].forEach((i) => (points[i].y = hip));
      return { t: 0, points, world: points };
    };
    // A phone in front, recorded on 26 December: standing, then beginning to bend. There the trunk looks longer, not shorter.
    const [standing, bending] = [at(0.48, 0.31), at(0.46, 0.26)];
    expect(heightOf("rdl", "both", bending, build)).toBeGreaterThan(heightOf("rdl", "both", standing, build));
    expect(heightOf("deadlift", "both", bending, build)).toBeLessThan(heightOf("deadlift", "both", standing, build));
  });

  it("measures every movement from 0 at its start to 1 at its turn", () => {
    for (const move of MOVES) {
      const [start, turn] = RULES[move].way;
      expect(progressOf(move, start, 1)).toBeCloseTo(0);
      expect(progressOf(move, turn, 1)).toBeCloseTo(1);
    }
  });

  it("starts at the shoulders when the weights were lifted there first and put down at the end", () => {
    const swings = createSwings();
    const at = (t: number) => {
      if (t < 1000) return -1.25;
      if (t < 1800) return -1.25 + (1.5 * (t - 1000)) / 800;
      if (t < 3000) return 0.25;
      if (t < 9000) return 0.15 + (0.8 * (1 - Math.cos((Math.PI * (t - 3000)) / 1000))) / 2;
      return Math.max(-1.25, 0.15 - (t - 9000) / 500);
    };
    const found = [];
    for (let t = 0; t <= 11_000; t += 50) found.push(swings.push(t, at(t)));
    const reps = found.filter((swing) => swing !== null);
    expect(reps).toHaveLength(3);
    for (const { from, to } of reps) expect(to - from).toBeLessThan(2500);
    expect(reps[0].from).toBeGreaterThan(2500);
    expect(reps[2].to).toBeLessThan(9300);
  });

  it("does not take small movements for reps", () => {
    expect(wave(5, 0.15)).toHaveLength(0);
  });
});

describe("form judge: a recorded set", () => {
  it("judges each rep and names the mistake", () => {
    const reps = play("squat");
    expect(reps.map(({ kind }) => kind)).toEqual(["good", "good", "fault", "good"]);
    expect(reps[2].faults[0]).toBe("chest_drops");
  });

  it("does not count squats as another exercise", () => {
    for (const move of READY.filter((one) => one !== "squat")) expect(play(move).filter(({ kind }) => kind === "good" || kind === "fault")).toHaveLength(0);
  });

  it("counts squats with hanging arms the same", () => {
    // Elbows and wrists straight below the shoulders, in the picture and in space.
    const hang = (points: Point[], arm: number) => points.map((point, i) => {
      if (i < 13 || i > 22) return point;
      const shoulder = points[i % 2 ? 11 : 12];
      return { ...point, x: shoulder.x, y: shoulder.y - (i < 15 ? arm / 2 : arm), z: shoulder.z };
    });
    const hanging = frames.map((frame) => ({ ...frame, points: hang(frame.points, 0.2), world: hang(frame.world, 0.5) }));
    expect(play("squat", hanging).map(({ kind }) => kind)).toEqual(["good", "good", "fault", "good"]);
  });

  it("keeps what it refused, so the person can show it", () => {
    const session = createSession({ ...model("squat"), gate: 2 });
    frames.forEach((frame, i) => session.push(frame, film.times[i], film.aspect));
    const reps = session.finish();
    const recording = createRecorder("squat").finish(reps, session.refused());
    expect(recording.refused).toHaveLength(session.refused().length);
    expect(session.refused().length).toBeGreaterThan(0);
    expect(session.refused().every(({ kind }) => kind === "other")).toBe(true);
  });

  it("says why it did not count a movement", () => {
    const session = createSession({ ...model("squat"), gate: 2 });
    frames.forEach((frame, i) => session.push(frame, film.times[i], film.aspect));
    session.finish();
    // The third rep of the film leans far forward.
    expect(session.refused()[2].reason).toBe("chest_drops");
    for (const lang of ["tr", "en"]) {
      const { words } = wordsFor(lang);
      for (const move of MOVES) {
        for (const reason of [...FAULTS[move], "feet_apart", "feet_together", "not_lying", "not_tall", "wrong_path"] as const) {
          const { name, cue } = reasonWords(words, move, reason);
          expect(name && cue).toBeTruthy();
        }
      }
    }
  });

  it("never calls a rep right that was hidden", () => {
    const hidden = frames.map((frame) => ({ ...frame, points: frame.points.map((point, i) => (i >= 25 && i <= 32 && frame.t > 1_500 ? { ...point, v: 0.1 } : point)) }));
    expect(play("squat", hidden).filter(({ kind }) => kind === "good")).toHaveLength(0);
  });

  it("ends the set when the person is gone, not before the first rep", () => {
    const session = createSession(model("squat"));
    frames.forEach((frame, i) => session.push(frame, film.times[i], film.aspect));
    const end = film.times.at(-1)!;
    expect(session.push(null, end + 2_000, film.aspect)).toMatchObject({ phase: "running", isLost: true });
    expect(session.push(null, end + 8_000, film.aspect).phase).toBe("ended");
    const empty = createSession(model("squat"));
    expect(empty.push(null, 60_000, film.aspect).phase).toBe("placing");
  });
});

describe("form judge: where the person stands", () => {
  const moved = (by: number): Frame => ({ ...frames[0], points: frames[0].points.map((point) => ({ ...point, y: point.y + by })) });

  it("asks for a step back when the feet are cut off", () => {
    expect(placementOf("squat", frames[0], film.aspect)).toBe("good");
    expect(placementOf("squat", moved(-0.4), film.aspect)).toBe("too_close");
    expect(placementOf("squat", null, film.aspect)).toBe("nobody");
  });

  it("does not send somebody closer who bends towards the camera", () => {
    // The hips come up to the shoulders in the picture: the trunk points at the phone.
    const { points } = frames[0];
    const by = points[11].y - points[23].y;
    const middle = (points[11].x + points[12].x) / 2;
    const width = { 11: 0.09, 12: -0.09 } as Record<number, number>;
    const bent = { ...frames[0], points: points.map((point, i) => (i >= 23 ? { ...point, y: point.y + by } : i in width ? { ...point, x: middle + width[i] } : point)) };
    expect(placementOf("rdl", bent, film.aspect)).toBe("good");
  });

  it("does not believe legs that the model only guesses", () => {
    // Somebody who holds the phone: the shoulders are seen, everything below is made up.
    const guessed = { ...frames[0], points: frames[0].points.map((point, i) => ({ ...point, v: i < 23 ? 0.9 : 0.1 })) };
    expect(placementOf("squat", guessed, film.aspect)).toBe("too_close");
    expect(placementOf("thrust", guessed, film.aspect)).toBe("too_close");
    expect(placementOf("squat", { ...guessed, points: guessed.points.map((point) => ({ ...point, v: 0.1 })) }, film.aspect)).toBe("nobody");
  });

  it("does not begin an exercise on the floor with somebody who still stands", () => {
    for (const move of ["thrust", "bridge", "pushup", "legraise"] as const) expect(placementOf(move, frames[0], film.aspect), move).toBe("not_ready");
  });

  it("keeps room for the hands of a press", () => {
    const top = Math.max(...frames[0].points.map(({ y }) => y));
    expect(placementOf("press", moved(0.99 - top), film.aspect)).toBe("too_close");
  });
});

describe("form judge: result", () => {
  const rep = (kind: Verdict["kind"], faults: Verdict["faults"] = [], worst = 0): Verdict => ({ t: 0, kind, faults, worst, sizes: {}, small: null, joint: null, isFixed: false, isHalf: false, sure: 1, limb: "both", reason: null, reach: 1, seconds: 2, frames: [] });

  it("does not count unseen reps as right and picks the most frequent mistake", () => {
    const summary = summarize([rep("good", [], -0.4), rep("good", [], -0.1), rep("unseen"), rep("fault", ["heels_lift"], 0.4), rep("fault", ["knees_cave"], 0.1), rep("fault", ["knees_cave"], 0.2)]);
    expect(summary).toMatchObject({ reps: 6, good: 2, unseen: 1, faults: [{ id: "knees_cave", reps: 2 }, { id: "heels_lift", reps: 1 }] });
    expect(summary.best?.worst).toBe(-0.4);
    expect(summary.worst).toMatchObject({ faults: ["knees_cave"], worst: 0.2 });
  });

  it("has words, marked parts and a limit for every mistake", () => {
    for (const move of READY) {
      const { limits, nets, more, notes, blind } = model(move);
      for (const fault of faultsOf(move)) {
        expect(linesFor(move, fault, "left").length, `${move} ${fault}`).toBeGreaterThan(0);
        for (const lang of ["tr", "en"]) {
          const { name, cue, why } = faultWords(wordsFor(lang).words, move, fault);
          for (const text of [name, cue, why]) expect(text, `${move} ${fault}`).toBeTruthy();
        }
      }
      for (const fault of FAULTS[move]) {
        for (const side of ["front", "diagonal", "side", "behind"] as const) expect(limits[side][fault]).toBeGreaterThanOrEqual(0.3);
      }
      // Whatever the start screen promises is told from at least one side.
      for (const fault of EXTRAS[move]) {
        const sides = (["front", "diagonal", "side", "behind"] as const).filter((side) => !blind[side].includes(fault));
        expect(sides.some((side) => limits[side][fault] !== undefined || notes[side][fault] !== undefined), `${move} ${fault}`).toBe(true);
      }
      const seen = EXTRAS[move].filter((id) => id !== "drops_fast").length;
      expect(more).toHaveLength(5);
      for (const net of more!) expect(net.outputs).toBe(seen + 1);
      for (const net of nets) expect(net.outputs).toBe(FAULTS[move].length + 1);
    }
  });

  it("tells a weight that is dropped from one that is lowered, only on the way down", () => {
    expect(dropOf("squat", { pace: [150, 600] }, 30)).toBeGreaterThan(0.5);
    expect(dropOf("squat", { pace: [600, 150] }, 30)).toBeLessThan(0.5);
    expect(dropOf("curl", { pace: [600, 150] }, 30)).toBeGreaterThan(0.5);
    // Nobody lowers a deadlift the same way, and few pictures say nothing about speed.
    expect(dropOf("deadlift", { pace: [100, 100] }, 30)).toBe(0);
    expect(dropOf("squat", { pace: [150, 600] }, 5)).toBe(0);
  });

  it("measures hips that come up before the chest", () => {
    const steps = new Float32Array(CHANNELS * STEPS);
    const shoulders = [3, 4].map((joint) => (joint * 5 + 4) * STEPS);
    shoulders.forEach((from) => steps.fill(1, from, from + STEPS));
    expect(hipsLead({ steps, globals: new Float32Array(6) })).toBeCloseTo(0);
    shoulders.forEach((from) => steps.fill(0.8, from + 12, from + 15));
    expect(hipsLead({ steps, globals: new Float32Array(6) })).toBeCloseTo(0.2);
  });

  it("knows a lost picture from an uneven camera", () => {
    const at = (...times: number[]) => times.map((t) => ({ t }));
    expect(wasLost(at(0, 67, 134, 268, 335, 402))).toBe(true);
    expect(wasLost(at(0, 33, 66, 132, 165, 198))).toBe(false);
    expect(wasLost(at(0, 100, 200, 350, 450, 550))).toBe(false);
    expect(wasLost([])).toBe(false);
  });

  it("says what is wrong in the words of the movement", () => {
    const { words } = wordsFor("en");
    // In a curl the arm must straighten at the bottom, in a press the hands must come down, in a pulldown reach up.
    const cues = (["curl", "press", "lat"] as const).map((move) => faultWords(words, move, "no_full_stretch").cue);
    expect(new Set(cues).size).toBe(3);
  });

  it("refuses features of another shape", () => {
    expect(() => createNet(model("curl").nets[0])({ steps: new Float32Array(3), globals: new Float32Array(6) })).toThrow();
  });

  it("records joints only, on a clock that starts at zero", () => {
    const recorder = createRecorder("squat");
    recorder.push(frames[0], 5_000, 0.75);
    recorder.push(null, 5_100, 0.75);
    const recording = recorder.finish([{ ...rep("good"), t: 7_000 }]);
    expect(recording.frames.map(({ t }) => t)).toEqual([0, 100]);
    expect(recording.frames[0].points?.[0]).toHaveLength(6);
    expect(recording.reps[0]).toMatchObject({ from: 0, to: 2_000, kind: "good", isWrong: false });
  });
});

describe("the coach", () => {
  const rep = (chest: number, faults: Verdict["faults"] = []): Verdict => ({
    t: 0, kind: faults.length > 0 ? "fault" : "good", faults, worst: 0, sizes: { chest_drops: chest }, small: null, joint: null, isFixed: false, isHalf: false, sure: 1, limb: "both", reach: 1, seconds: 2, frames: [], reason: null,
  });
  const notes = { front: { chest_drops: { once: 0.3, again: 0.15 } }, diagonal: {}, side: {}, behind: {} };
  const watch = (sizes: number[]) => {
    const coach = createCoach(notes);
    return sizes.map((size) => coach.push(rep(size), "front").small);
  };

  it("says a small mistake at once when it is sure of it", () => {
    expect(watch([0.05, 0.4])).toEqual([null, "chest_drops"]);
  });

  it("says a smaller one only when it stays", () => {
    expect(watch([0.2, 0.2, 0.2, 0.2])).toEqual([null, null, "chest_drops", "chest_drops"]);
    expect(watch([0.2, 0.02, 0.02, 0.2])).toEqual([null, null, null, null]);
    expect(watch([0.29, 0.29, 0.02])).toEqual([null, null, null]);
  });

  it("puts a joint outside of its normal range before any suspicion", () => {
    expect(createCoach(notes).push({ ...rep(0.4), joint: "too_deep" }, "front").small).toBe("too_deep");
  });

  it("notices when the mistake is gone, and says nothing where it cannot see", () => {
    const coach = createCoach(notes);
    coach.push(rep(0.8, ["chest_drops"]), "front");
    expect(coach.push(rep(0.01), "front")).toEqual({ small: null, isFixed: true });
    expect(createCoach(notes).push(rep(0.9), "side")).toEqual({ small: null, isFixed: false });
  });
});

describe("half reps", () => {
  /** Goes to each height and back in two seconds and rests for one second in between. */
  const watch = (heights: number[], isRep: (height: number) => boolean) => {
    const halves = createHalves();
    const found: number[] = [];
    heights.forEach((height, k) => {
      for (let t = 0; t < 3_000; t += 50) {
        const at = k * 3_000 + t;
        if (halves.push(at, t < 2_000 ? height * Math.sin((Math.PI * t) / 2_000) ** 2 : 0, false)) found.push(k);
      }
      if (isRep(height)) halves.rep({ from: k * 3_000 + 200, top: k * 3_000 + 1_000, to: k * 3_000 + 1_800, low: 0, high: height, rest: [k * 3_000, k * 3_000 + 2_000], pace: [400, 400] });
    });
    return found;
  };
  const isRep = (height: number) => height > 0.5;

  it("notices a rep that was given up early, not the swaying between two reps", () => {
    expect(watch([1, 1, 0.2, 1], isRep)).toEqual([2]);
    expect(watch([1, 1, 0.08, 1], isRep)).toEqual([]);
  });

  it("needs several alike when no rep came before them", () => {
    expect(watch([0.2, 1], isRep)).toEqual([]);
    expect(watch([0.2, 0.2, 0.2], isRep)).toEqual([2]);
  });
});

describe("what is measured about somebody on their hands", () => {
  /** Shoulders, elbows and wrists seen from the front; `out` is how far the elbows stick out. */
  const pose = (out: number) => {
    const steps = new Float32Array(CHANNELS * STEPS);
    const put = (joint: number, x: number, y: number) => {
      for (let k = 0; k < STEPS; k++) [x, y, 0, x, y].forEach((value, c) => (steps[(joint * 5 + c) * STEPS + k] = value));
    };
    [-1, 1].forEach((side, i) => {
      put(3 + i, side * 0.35, 1);
      put(5 + i, side * (0.35 + out), 0.5);
      put(7 + i, side * 0.35, 0);
    });
    return steps;
  };

  it("tells a straight arm from a bent one", () => {
    expect(armsStraight(pose(0))).toBeCloseTo(180, 0);
    expect(armsStraight(pose(0.5))).toBeCloseTo(90, 0);
  });

  it("says less about bent arms the straighter they are, and nothing when a slow phone took too few pictures", () => {
    expect(bentArms(0.8, 20, 150)).toBeCloseTo(0.8);
    expect(bentArms(0.8, 20, 168)).toBeCloseTo(0.3);
    expect(bentArms(0.8, 20, 178)).toBe(0);
    expect(bentArms(0.8, 9, 150)).toBe(0);
  });

  it("measures heights in shoulder widths, and stays finite when the shoulders cover each other", () => {
    const rows = measure(pose(0));
    expect(rows).toHaveLength(MEASURES * STEPS);
    expect(rows[0]).toBeCloseTo(1 / 0.7);
    expect([...measure(new Float32Array(CHANNELS * STEPS))].every(Number.isFinite)).toBe(true);
  });

  it("knows exactly in front from a step beside it, only where the model does", () => {
    const at = (degrees: number, limits: Partial<Model["limits"]>) => viewOf({ limits: { front: {}, diagonal: {}, side: {}, behind: {}, ...limits } }, Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180));
    expect([at(4, { ahead: {} }), at(-4, { ahead: {} }), at(15, { ahead: {} }), at(4, {}), at(90, { ahead: {} })]).toEqual(["ahead", "ahead", "front", "front", "side"]);
  });
});
