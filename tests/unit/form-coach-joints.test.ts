import { describe, expect, it } from "vitest";
import { directionOf, HAND, placeOf, toFrame, turnFrame, turnNeeded, type Frame, type Point } from "@/lib/form-coach/frame";
import { isTooSlow, learnFrom, wishOf } from "@/lib/form-coach/model-choice";
import { createTracker } from "@/lib/form-coach/tracker";

const [LEFT_KNEE, RIGHT_KNEE, LEFT_WRIST] = [25, 26, 15];
const STEP_MS = 50;

/** A person seen at an angle: the right side stands a little further to the right. */
function body(t: number, change?: (points: Point[]) => void): Frame {
  const heights: Record<number, number> = { 7: 0.9, 11: 0.8, 13: 0.65, 15: 0.5, 17: 0.47, 19: 0.47, 21: 0.47, 23: 0.5, 25: 0.3, 27: 0.1, 29: 0.08, 31: 0.08, 33: 0.47 };
  const points: Point[] = Array.from({ length: 35 }, () => ({ x: 0.5, y: 0.9, z: 0, v: 0.9 }));
  for (const [left, y] of Object.entries(heights)) {
    points[Number(left)] = { x: 0.4, y, z: 0, v: 0.95 };
    points[Number(left) + 1] = { x: 0.6, y, z: 0, v: 0.8 };
  }
  change?.(points);
  return { t, points, world: points.map((p) => ({ ...p })) };
}

function follow(change: (i: number, points: Point[]) => void, count = 60): Frame[] {
  const tracker = createTracker();
  return Array.from({ length: count }, (_, i) => tracker.push(body(i * STEP_MS, (points) => change(i, points))));
}
const swapLegs = (points: Point[]) => {
  for (const i of [25, 27, 29, 31]) [points[i], points[i + 1]] = [points[i + 1], points[i]];
};

describe("joint tracker", () => {
  it("undoes a short mix-up of left and right, in the picture and in space", () => {
    const frames = follow((i, points) => {
      if (i >= 20 && i < 25) swapLegs(points);
    });
    for (const { points, world } of frames) {
      expect(points[LEFT_KNEE].x).toBeCloseTo(0.4);
      expect(world[RIGHT_KNEE].x).toBeCloseTo(0.6);
    }
  });

  it("believes the model when it insists on the other side", () => {
    const last = follow((i, points) => {
      if (i >= 20) swapLegs(points);
    }).at(-1)!;
    expect(last.points[LEFT_KNEE].x).toBeCloseTo(0.6);
  });

  it("ignores a joint that is thrown away for a moment and follows a lasting change", () => {
    const thrown = follow((i, points) => {
      if (i === 20 || i === 21) points[LEFT_WRIST] = { ...points[LEFT_WRIST], x: 0.95 };
    });
    for (const { points } of thrown) expect(points[LEFT_WRIST].x).toBeCloseTo(0.4);
    const moved = follow((i, points) => {
      if (i >= 20) points[LEFT_WRIST] = { ...points[LEFT_WRIST], x: 0.95 };
    });
    expect(moved.at(-1)!.points[LEFT_WRIST].x).toBeCloseTo(0.95);
  });

  it("keeps a joint for a moment behind something, but not longer", () => {
    const hide = (until: number) =>
      follow((i, points) => {
        if (i >= 20 && i < until) points[LEFT_KNEE] = { ...points[LEFT_KNEE], v: 0.4 };
      });
    expect(Math.min(...hide(24).map(({ points }) => points[LEFT_KNEE].v))).toBeGreaterThanOrEqual(0.6);
    expect(hide(40)[35].points[LEFT_KNEE].v).toBe(0.4);
  });

  it("does not hold on to one person when another one is found", () => {
    const frames = follow((i, points) => {
      if (i >= 20) for (const point of points) point.x += 0.8;
    });
    expect(frames[21].points[23].x).toBeGreaterThan(1);
  });
});

describe("what the camera sees", () => {
  const raw = Array.from({ length: 33 }, (_, i) => ({ x: i / 100, y: 0.5, z: 0, visibility: i === 19 ? 0.4 : 0.9 }));

  it("adds the middle of both hands, as sure as the less sure knuckle", () => {
    const { points } = toFrame(0, raw, raw, 1);
    expect(points).toHaveLength(35);
    expect(points[HAND]).toMatchObject({ x: 0.18, v: 0.4 });
    expect(points[HAND + 1]).toMatchObject({ x: 0.19, v: 0.9 });
  });

  const turned = (degrees: number): Frame => {
    const frame = body(0);
    const angle = (degrees * Math.PI) / 180;
    for (const left of [11, 23]) {
      frame.world[left] = { x: 0.15 * Math.cos(angle), y: 0, z: 0.15 * Math.sin(angle), v: 0.9 };
      frame.world[left + 1] = { x: -0.15 * Math.cos(angle), y: 0, z: -0.15 * Math.sin(angle), v: 0.9 };
    }
    return frame;
  };

  it("reads the direction of the body and names the place of the phone", () => {
    const places = [0, 15, 45, 90, 140, 175, -90].map((angle) => placeOf(Math.round(directionOf(turned(angle))!)));
    expect(places).toEqual(["front", "front", "diagonal", "side", "rear", "back", "side"]);
  });

  it("does not guess a direction from a body without width", () => {
    expect(directionOf(body(0))).not.toBeNull();
    const flat = body(0, (points) => {
      for (const i of [11, 12, 23, 24]) points[i].x = 0.5;
    });
    expect(directionOf(flat)).toBeNull();
  });

  it.each([-170, -120, -60, 0, 30, 100, 160])("looks at a person standing at %i degrees as if from the side", (angle) => {
    const frame = turned(angle);
    const seen = directionOf(turnFrame(frame, turnNeeded(angle, "side"), 1))!;
    expect(Math.abs(seen)).toBeCloseTo(90);
    // Left stays left: the near side does not change.
    expect(Math.sign(seen)).toBe(angle < 0 ? -1 : 1);
  });

  it("never turns a view from above", () => {
    expect(turnNeeded(70, "above")).toBe(0);
  });
});

describe("choice of the pose model", () => {
  it("offers the largest model only to a device that was fast enough, and drops it when it is slow", () => {
    expect(learnFrom("full", 20, null)).toBe("fast");
    expect(learnFrom("full", 60, null)).toBeNull();
    expect(learnFrom("full", null, null)).toBeNull();
    expect(learnFrom("lite", 10, null)).toBeNull();
    expect(learnFrom("heavy", 50, "exact")).toBe("exact");
    expect(learnFrom("heavy", 120, "exact")).toBe("slow");
    expect(learnFrom("full", 20, "slow")).toBe("slow");
  });

  it("goes down to the smallest model where the normal one would stutter", () => {
    expect(learnFrom("full", 120, null)).toBe("light");
    expect(learnFrom("lite", 120, "light")).toBe("light");
    expect([isTooSlow("full", 120), isTooSlow("full", 50), isTooSlow("lite", 120), isTooSlow("full", null)]).toEqual([true, false, false, false]);
    expect([wishOf("light"), wishOf("exact"), wishOf("fast"), wishOf("slow"), wishOf(null)]).toEqual(["light", "exact", null, null, null]);
  });
});
