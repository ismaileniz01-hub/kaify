import { directionOf, perMetre, type Frame, type Point } from "@/lib/form-coach/frame";

/** Numbers of the left points in the pose model. The right one follows directly. */
export const L = { shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27, heel: 29, toe: 31 } as const;

const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const middle = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });
export const midOf = (points: Point[], left: number) => middle(points[left], points[left + 1]);

/** What does not change while somebody trains. Lengths in metres, `scale` in picture heights per metre. */
export type Build = { torso: number; arm: number; leg: number; scale: number; sin: number; cos: number };

/** How fast the build follows new pictures; the first ones count more. */
const STEADY = 0.04;

function buildOf(frame: Frame): Build | null {
  const { world } = frame;
  const scale = perMetre(frame);
  const direction = directionOf(frame);
  if (scale === null) return null;
  const pair = (a: number, b: number) => (gap(world[a], world[b]) + gap(world[a + 1], world[b + 1])) / 2;
  const angle = ((direction ?? 0) * Math.PI) / 180;
  return {
    torso: gap(midOf(world, L.shoulder) as Point, midOf(world, L.hip) as Point),
    arm: pair(L.shoulder, L.elbow) + pair(L.elbow, L.wrist),
    leg: pair(L.hip, L.knee) + pair(L.knee, L.ankle),
    scale,
    sin: Math.sin(angle),
    cos: Math.cos(angle),
  };
}

/** Learns the size and the direction of a person from picture to picture, so nobody has to stand still first. */
export function createBuilder() {
  let build: Build | null = null;
  let count = 0;
  return {
    push(frame: Frame): Build | null {
      const now = buildOf(frame);
      if (!now) return build;
      count += 1;
      const share = Math.max(STEADY, 1 / count);
      const before = build ?? now;
      build = Object.fromEntries(
        (Object.keys(now) as Array<keyof Build>).map((key) => [key, before[key] + share * (now[key] - before[key])]),
      ) as Build;
      return build;
    },
    reset() {
      build = null;
      count = 0;
    },
  };
}
