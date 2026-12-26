import { createSmoother, HAND, type Frame, type Point } from "./frame";
import { SESSION_RULES } from "./instruction";

/** Left points of each limb. The right point of a pair follows directly. */
const LIMBS = [
  { by: [13, 15], all: [13, 15, 17, 19, 21, HAND] },
  { by: [25, 27], all: [25, 27, 29, 31] },
] as const;
const [LEFT_SHOULDER, RIGHT_SHOULDER, LEFT_HIP, RIGHT_HIP] = [11, 12, 23, 24];

/** After a longer break nothing is known about the old position any more. */
const FRESH_MS = 300;
/** If the model insists for this long, it is right and the repair was wrong. */
const SWAP_MS = 600;
const JUMP_MS = 200;
/** A joint hidden for a moment, as behind a passing weight, stays known for this long. */
const HIDDEN_MS = 250;
const BARELY_SEEN = 0.3;
/** Limbs closer together than this, in torso lengths, cannot be told apart by their place. */
const APART = 0.25;
/** No joint moves further than this between two pictures: torso lengths, plus torso lengths per second. */
const JUMP = 0.15;
const TOP_SPEED = 10;

const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Follows every joint from picture to picture. A single picture can swap left
 * and right, throw a joint across the room or lose it for a moment; the
 * pictures before it show that this cannot be true.
 */
export function createTracker() {
  const smoother = createSmoother();
  let before: Frame | null = null;
  let swappedSince: Array<number | null> = [];
  let jumpedSince: Array<number | null> = [];
  let seenAt: number[] = [];

  const reset = () => {
    smoother.reset();
    before = null;
  };

  function repair(raw: Frame, last: Frame): Frame {
    const { t } = raw;
    const points = [...raw.points];
    const world = [...raw.world];
    const torso = Math.max(
      0.05,
      gap(last.points[LEFT_SHOULDER], last.points[LEFT_HIP]),
      gap(last.points[RIGHT_SHOULDER], last.points[RIGHT_HIP]),
    );

    LIMBS.forEach(({ by, all }, limb) => {
      const sum = (distance: (left: number) => number) => by.reduce((total, left) => total + distance(left), 0);
      const apart = sum((i) => gap(last.points[i], last.points[i + 1])) / by.length;
      const kept = sum((i) => gap(points[i], last.points[i]) + gap(points[i + 1], last.points[i + 1]));
      const crossed = sum((i) => gap(points[i], last.points[i + 1]) + gap(points[i + 1], last.points[i]));
      const isSwapped = apart > APART * torso && crossed < kept / 2;
      swappedSince[limb] = isSwapped ? (swappedSince[limb] ?? t) : null;
      if (!isSwapped || t - swappedSince[limb]! > SWAP_MS) return;
      for (const i of all) {
        [points[i], points[i + 1]] = [points[i + 1], points[i]];
        [world[i], world[i + 1]] = [world[i + 1], world[i]];
      }
    });

    const limit = (JUMP + (TOP_SPEED * (t - last.t)) / 1000) * torso;
    // Both hips at once: the person moved, or it is another person. That is for the analyser to decide.
    const isBodyJump = [LEFT_HIP, RIGHT_HIP].every((i) => gap(points[i], last.points[i]) > limit);
    points.forEach((point, i) => {
      if (point.v >= SESSION_RULES.minLandmarkConfidence) seenAt[i] = t;
      const isJump = !isBodyJump && gap(point, last.points[i]) > limit;
      jumpedSince[i] = isJump ? (jumpedSince[i] ?? t) : null;
      if (isJump && t - jumpedSince[i]! <= JUMP_MS) {
        points[i] = last.points[i];
        world[i] = last.world[i];
      } else if (point.v < SESSION_RULES.minLandmarkConfidence && point.v >= BARELY_SEEN && t - seenAt[i] <= HIDDEN_MS) {
        points[i] = { ...point, v: SESSION_RULES.minLandmarkConfidence };
      }
    });
    return { ...raw, points, world };
  }

  return {
    push(raw: Frame): Frame {
      if (!before || raw.t - before.t > FRESH_MS || raw.t <= before.t) {
        swappedSince = [];
        jumpedSince = [];
        seenAt = raw.points.map((point) => (point.v >= SESSION_RULES.minLandmarkConfidence ? raw.t : -Infinity));
        before = raw;
      } else {
        before = repair(raw, before);
      }
      return smoother.push(before);
    },
    /** The last picture repaired but not smoothed: exactly where the joints were seen. */
    seen: (): Frame | null => before,
    reset,
  };
}
