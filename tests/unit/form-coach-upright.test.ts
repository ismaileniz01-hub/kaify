import { describe, expect, it } from "vitest";
import { createSetAnalyser } from "@/lib/form-coach/analyser";
import { measure, toFrame, type Frame, type Scene } from "@/lib/form-coach/frame";
import { getInstruction } from "@/lib/form-coach/instruction";
import { OUTLINE_AT, readOutline } from "@/lib/form-coach/outline";
import { createRepCounter } from "@/lib/form-coach/rep-counter";
import { createTurner, turnBack, turnBackInSpace, type Turn } from "@/lib/form-coach/upright";

type Spot = { x: number; y: number };
/** 33 points at one place, except the nose and both hips. */
const body = (nose: Spot, hip: Spot) => Array.from({ length: 33 }, (_, i) => (i === 0 ? nose : hip));

/** What drawing the picture turned does to a place in it. */
const turned = ({ x, y }: Spot, turn: Turn): Spot => (turn === 0 ? { x, y } : turn === 1 ? { x: 1 - y, y: x } : { x: y, y: 1 - x });

describe("turning the picture for people who lie down", () => {
  it.each([0, 1, -1] as const)("finds the real place again (%i)", (turn) => {
    const place = { x: 0.2, y: 0.7 };
    const back = turnBack(turned(place, turn), turn);
    expect(back.x).toBeCloseTo(place.x);
    expect(back.y).toBeCloseTo(place.y);
    // A quarter turn moves directions exactly as it moves places, without the shift.
    const [a, b] = [{ x: 0.5, y: 0.5 }, { x: 0.6, y: 0.3 }];
    const [ta, tb] = [turned(a, turn), turned(b, turn)];
    const direction = turnBackInSpace({ x: tb.x - ta.x, y: tb.y - ta.y }, turn);
    expect(direction.x).toBeCloseTo(0.1);
    expect(direction.y).toBeCloseTo(-0.2);
  });

  it("puts the head at the top, whichever side it is on", () => {
    for (const [nose, hip, expected] of [
      [{ x: 0.2, y: 0.5 }, { x: 0.6, y: 0.5 }, 1],
      [{ x: 0.8, y: 0.5 }, { x: 0.4, y: 0.5 }, -1],
    ] as const) {
      const turner = createTurner();
      turner.found(body(nose, hip), 16 / 9, 0);
      expect(turner.turn()).toBe(expected);
      // Seen in the turned picture the person is upright now, so it stays that way.
      turner.found(body(turned(nose, expected), turned(hip, expected)), 9 / 16, 50);
      expect(turner.turn()).toBe(expected);
    }
  });

  it("turns back when the person sits up, and leaves upright people alone", () => {
    const turner = createTurner();
    turner.found(body({ x: 0.5, y: 0.2 }, { x: 0.5, y: 0.6 }), 1, 0);
    expect(turner.turn()).toBe(0);
    turner.found(body({ x: 0.2, y: 0.5 }, { x: 0.6, y: 0.5 }), 1, 50);
    expect(turner.turn()).toBe(1);
    turner.found(body(turned({ x: 0.5, y: 0.2 }, 1), turned({ x: 0.5, y: 0.6 }, 1)), 1, 100);
    expect(turner.turn()).toBe(0);
  });

  it("tries every direction while nobody is found", () => {
    const turner = createTurner();
    const seen = new Set<Turn>();
    for (let t = 0; t < 3_000; t += 50) {
      turner.found(null, 1, t);
      seen.add(turner.turn());
    }
    expect(seen).toEqual(new Set([0, 1, -1]));
  });

  it("is used for bench exercises only", () => {
    expect(getInstruction("gym.bench_press")!.lying).toBe(true);
    expect(getInstruction("gym.lat_pulldown")!.lying).toBe(false);
  });
});

/** A picture of 200 x 200 with a body between `back(y)` and x = 120. */
const mask = (back: (y: number) => number) => {
  const size = 200;
  const data = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) data[y * size + x] = x >= back(y) && x <= 120 ? 1 : 0;
  return { data, width: size, height: size, from: 0.5 };
};

describe("edge of the back", () => {
  const [hip, shoulder] = [{ x: 0.5, y: 0.75 }, { x: 0.5, y: 0.25 }];

  it("measures from the hip-shoulder line to both sides", () => {
    const outline = readOutline(mask(() => 80), hip, shoulder, 1)!;
    for (const distance of outline.left) expect(distance).toBeCloseTo(0.2, 1);
    for (const distance of outline.right) expect(distance).toBeCloseTo(0.2, 1);
  });

  it("gives the same numbers for someone who bends over", () => {
    const flat = mask(() => 80);
    const size = flat.width;
    // The same body turned by 90 degrees: hip on the left, shoulder on the right, back on top.
    const data = new Float32Array(size * size);
    for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) data[x * size + (size - 1 - y)] = flat.data[y * size + x];
    const outline = readOutline({ ...flat, data }, { x: 0.25, y: 0.5 }, { x: 0.75, y: 0.5 }, 1)!;
    for (const distance of outline.left) expect(distance).toBeCloseTo(0.2, 1);
  });

  it("shows a round back as a larger distance in the middle", () => {
    const outline = readOutline(mask((y) => 80 - 25 * Math.max(0, 1 - ((y - 100) / 50) ** 2)), hip, shoulder, 1)!;
    expect(outline.left[OUTLINE_AT.indexOf(0.5)]!).toBeGreaterThan(outline.left[0]! + 0.12);
  });

  it("says nothing without a body or without a torso", () => {
    expect(readOutline(mask(() => 200), hip, shoulder, 1)!.left.every((value) => value === null)).toBe(true);
    expect(readOutline(mask(() => 80), hip, hip, 1)).toBeNull();
  });
});

/** Someone bent over, seen from the left side with the head on the left. `curve` is how far the back stands out. */
function bentOver(t: number, p: number, curve: number | null): Frame {
  const at: Record<number, [number, number]> = {
    0: [0.22, 0.5], 7: [0.26, 0.47], 11: [0.34, 0.45], 23: [0.6, 0.42], 25: [0.56, 0.65], 27: [0.6, 0.88], 29: [0.62, 0.9], 31: [0.54, 0.9],
    13: [0.36 + 0.06 * p, 0.6 - 0.12 * p], 15: [0.36 + 0.1 * p, 0.75 - 0.22 * p], 17: [0.36 + 0.1 * p, 0.78 - 0.22 * p], 19: [0.36 + 0.1 * p, 0.78 - 0.22 * p],
  };
  const raw = Array.from({ length: 33 }, (_, i) => {
    const near = i === 0 || i % 2 === 1;
    const [x, y] = at[near ? i : i - 1] ?? [0.3, 0.46];
    return { x, y, z: near ? -0.1 : 0.1, visibility: near ? 0.95 : 0.4 };
  });
  const back = { left: OUTLINE_AT.map(() => 0.1), right: OUTLINE_AT.map(() => curve) };
  return toFrame(t, raw, raw.map((q) => ({ ...q, x: q.x - 0.6, y: q.y - 0.42 })), 1, curve === null ? null : { left: back, right: back });
}

describe("back check", () => {
  const row = (curve: number | null) => {
    const analyser = createSetAnalyser(getInstruction("gym.bent_over_row")!);
    for (let i = 0; i < 24 * 15; i += 1) {
      const s = i / 15;
      const p = s < 3 || s >= 21 ? 0 : (1 - Math.cos((2 * Math.PI * (s - 3)) / 3)) / 2;
      analyser.push(bentOver(s * 1000, p, curve), s * 1000);
    }
    return analyser.finish();
  };

  it("warns about a round back and not about a flat one", () => {
    expect(row(0.4).issues).toContainEqual(expect.objectContaining({ id: "back_rounds", severity: "stop" }));
    expect(row(0.22).issues.map(({ id }) => id)).not.toContain("back_rounds");
  });

  it("says that it did not check the back when its edge was hidden", () => {
    const result = row(null);
    expect(result.reps.counted).toBe(6);
    expect(result.notChecked).toContain("back_rounds");
  });

  it("does not take a weight or an arm behind the back for the back itself", () => {
    const frame = bentOver(0, 0, 0.22);
    const scene: Scene = { view: "side", rest: frame, forward: -1 };
    expect(measure("back_middle", frame, "left", scene)).toBeCloseTo(0.22);
    frame.outline!.left!.right[4] = 0.5;
    expect(measure("back_middle", frame, "left", scene)).toBeNull();
  });
});

describe("arm that passes the body", () => {
  it("is negative behind the back, whichever way the person looks", () => {
    for (const forward of [1, -1] as const) {
      const at = (elbow: number) => {
        const spots: Record<number, [number, number]> = { 11: [0.5, 0.3], 23: [0.5, 0.7], 13: [0.5 + forward * elbow, 0.45] };
        const raw = Array.from({ length: 33 }, (_, i) => ({ x: spots[i]?.[0] ?? 0.5, y: spots[i]?.[1] ?? 0.5, z: 0, visibility: 0.9 }));
        const frame = toFrame(0, raw, raw, 1);
        return measure("arm_swing", frame, "left", { view: "side", rest: frame, forward })!;
      };
      expect(at(0.15)).toBeCloseTo(45);
      expect(at(0)).toBeCloseTo(0);
      expect(at(-0.15)).toBeCloseTo(-45);
    }
  });

  it("counts one rep when the elbow goes past the torso and comes back", () => {
    const { signal, start, turn } = getInstruction("gym.t_bar_row")!.rep!;
    expect(signal).toBe("arm_swing");
    let reps = 0;
    // As in a trainer's set: 60 degrees in front of the body to 45 behind it.
    const counter = createRepCounter();
    for (let t = 0; t <= 12_500; t += 50) {
      const degrees = t > 12_000 ? 60 : 60 - 105 * ((1 - Math.cos((2 * Math.PI * t) / 3_000)) / 2);
      const rep = counter.push(t, (degrees - start) / (turn - start));
      if (rep && rep !== "short") reps += 1;
    }
    expect(reps).toBe(4);
  });
});

describe("people who begin at once", () => {
  it("takes the start of their own movement as the resting pose", () => {
    const analyser = createSetAnalyser(getInstruction("gym.bent_over_row")!);
    let state = null as ReturnType<typeof analyser.push> | null;
    for (let t = 0; t < 14_000; t += 66) state = analyser.push(bentOver(t, (1 - Math.cos((2 * Math.PI * t) / 3_000)) / 2, 0.22), t);
    expect(state!.phase).toBe("running");
    expect(state!.reps).toBeGreaterThanOrEqual(2);
  });
});

describe("arm position along the torso", () => {
  it("is the same standing and lying down", () => {
    const place = (points: Record<number, [number, number]>) =>
      toFrame(0, Array.from({ length: 33 }, (_, i) => ({ x: points[i]?.[0] ?? 0.5, y: points[i]?.[1] ?? 0.5, z: 0, visibility: 0.9 })), Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 0.9 })), 1);
    const standing = place({ 11: [0.5, 0.3], 23: [0.5, 0.7], 13: [0.4, 0.5] });
    const lying = place({ 11: [0.3, 0.5], 23: [0.7, 0.5], 13: [0.5, 0.4] });
    for (const frame of [standing, lying]) {
      expect(measure("elbow_below_shoulder", frame, "left", { view: "side", rest: frame, forward: 1 })).toBeCloseTo(0.5);
    }
  });
});
