import { SESSION_RULES } from "./instruction";
import { OUTLINE_AT, type Outline } from "./outline";
import { SIGNALS } from "./signals";
import type { CameraView, Landmark, SignalDef, SignalId } from "./types";

export type Side = "left" | "right";
export const SIDES: readonly Side[] = ["left", "right"];

/** x grows to the right and y grows upwards, both in picture heights. `v` is the confidence, 0-1. */
export type Point = { x: number; y: number; z: number; v: number };

/** One analysed picture: the pose points in the picture, and in metres around the hip. */
export type Frame = {
  t: number;
  points: Point[];
  world: Point[];
  /** The edge of the body next to the torso, measured from the left and from the right hip-shoulder line. */
  outline?: Record<Side, Outline | null> | null;
};

/** The model gives 33 points. The middle of each hand is added behind them. */
export const HAND = 33;
const KNUCKLES = [17, 19];

/** Index of the left point in the pose model; the right one follows directly. */
const INDEX = {
  ear: 7, shoulder: 11, elbow: 13, wrist: 15, hand: HAND, hip: 23, knee: 25, ankle: 27, heel: 29, toe: 31,
} as const;
type Part = keyof typeof INDEX;
const NOSE = 0;

export type Scene = {
  view: CameraView;
  /** The calibrated starting pose. */
  rest: Frame | null;
  /** +1 when the person faces the right edge of the picture, -1 for the left. */
  forward: 1 | -1;
};

/** "shoulder" means the side being measured, "leftShoulder" always the left one. */
function resolve(landmark: Landmark, side: Side): { part: Part; side: Side } {
  const match = /^(left|right)([A-Z].*)$/.exec(landmark);
  if (!match) return { part: landmark as Part, side };
  return { part: match[2].toLowerCase() as Part, side: match[1] as Side };
}

export function indexOf(landmark: Landmark, side: Side): number {
  const at = resolve(landmark, side);
  return INDEX[at.part] + (at.side === "right" ? 1 : 0);
}

export function pointOf(frame: Frame, landmark: Landmark, side: Side): Point | null {
  const point = frame.points[indexOf(landmark, side)];
  return point && point.v >= SESSION_RULES.minLandmarkConfidence ? point : null;
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const degrees = (radians: number) => (radians * 180) / Math.PI;

function angleAt(a: Point, b: Point, c: Point, depth: boolean): number | null {
  const u = [a.x - b.x, a.y - b.y, depth ? a.z - b.z : 0];
  const w = [c.x - b.x, c.y - b.y, depth ? c.z - b.z : 0];
  const size = Math.hypot(...u) * Math.hypot(...w);
  if (size < 1e-9) return null;
  const cosine = (u[0] * w[0] + u[1] * w[1] + u[2] * w[2]) / size;
  return degrees(Math.acos(Math.min(1, Math.max(-1, cosine))));
}

/** Reference length. Body parts keep their calibrated length, left-right widths are measured now. */
function referenceLength(frame: Frame, scene: Scene, per: readonly [Landmark, Landmark], side: Side): number | null {
  const isWidth = resolve(per[0], side).side !== resolve(per[1], side).side;
  const source = !isWidth && scene.rest ? scene.rest : frame;
  const a = pointOf(source, per[0], side) ?? pointOf(frame, per[0], side);
  const b = pointOf(source, per[1], side) ?? pointOf(frame, per[1], side);
  if (!a || !b) return null;
  const length = isWidth ? Math.abs(a.x - b.x) : distance(a, b);
  return length > 0.01 ? length : null;
}

/** Lines of the trunk, long enough to tell how large a metre is in the picture. */
const TRUNK = [[11, 12], [11, 23], [12, 24], [23, 24]] as const;

/** Picture lengths per metre. */
export function perMetre(frame: Frame): number | null {
  const size = (points: Point[]) => TRUNK.reduce((sum, [a, b]) => sum + distance(points[a], points[b]), 0);
  const metres = size(frame.world);
  return metres > 0.1 ? size(frame.points) / metres : null;
}

/** Computes one signal for one side of the body, or null when a point is not clearly visible. */
export function measure(id: SignalId, frame: Frame, side: Side, scene: Scene): number | null {
  const def: SignalDef = SIGNALS[id];
  const at = (landmark: Landmark) => pointOf(frame, landmark, side);

  switch (def.kind) {
    case "angle": {
      const [a, b, c] = [at(def.a), at(def.b), at(def.c)];
      if (!a || !b || !c) return null;
      // From the side the picture shows the true angle. From elsewhere limbs point
      // towards the camera, so the model's depth estimate is needed.
      if (scene.view === "side") return angleAt(a, b, c, false);
      // Its places in the picture are better than its places in space, so only the depth is taken from there.
      const scale = perMetre(scene.rest ?? frame);
      if (scale === null) return null;
      const inSpace = (landmark: Landmark, point: Point) => ({ ...point, z: frame.world[indexOf(landmark, side)].z * scale });
      return angleAt(inSpace(def.a, a), inSpace(def.b, b), inSpace(def.c, c), true);
    }
    case "tilt":
    case "lean": {
      const [from, to] = [at(def.from), at(def.to)];
      if (!from || !to) return null;
      const across = def.kind === "tilt" ? Math.abs(to.x - from.x) : (to.x - from.x) * scene.forward;
      return degrees(Math.atan2(across, to.y - from.y));
    }
    case "along": {
      const [a, b, from, to] = [at(def.a), at(def.b), at(def.from), at(def.to)];
      const length = referenceLength(frame, scene, [def.from, def.to], side);
      if (!a || !b || !from || !to || length === null) return null;
      const now = distance(from, to);
      if (now < 0.01) return null;
      return ((b.x - a.x) * (to.x - from.x) + (b.y - a.y) * (to.y - from.y)) / now / length;
    }
    case "back":
      return scene.view === "side" ? backEdge(frame, side, def) : null;
    case "offset": {
      const [point, from, to] = [at(def.point), at(def.from), at(def.to)];
      if (!point || !from || !to) return null;
      const length = distance(from, to);
      if (length < 0.01) return null;
      const [dx, dy] = [(to.x - from.x) / length, (to.y - from.y) / length];
      const cross = dx * (point.y - from.y) - dy * (point.x - from.x);
      if (scene.view === "side" || Math.abs(dx) > 0.5) return (cross * (Math.sign(dx) || 1)) / length;
      // An upright line seen from the front: positive points away from the middle of the body.
      const other = frame.points[indexOf("hip", side === "left" ? "right" : "left")];
      const toTheRight = -cross * (Math.sign(dy) || 1);
      return (toTheRight * (Math.sign(from.x - other.x) || 1)) / length;
    }
    case "gap": {
      const [a, b] = [at(def.a), at(def.b)];
      const length = referenceLength(frame, scene, def.per, side);
      if (!a || !b || length === null) return null;
      if (def.axis === "y") return (a.y - b.y) / length;
      if (def.axis === "forward") return ((a.x - b.x) * scene.forward) / length;
      return (def.axis === "x" ? Math.abs(a.x - b.x) : distance(a, b)) / length;
    }
    case "swing": {
      const [shoulder, elbow, hip] = [at("shoulder"), at("elbow"), at("hip")];
      if (!shoulder || !elbow || !hip) return null;
      const torso = { x: shoulder.x - hip.x, y: shoulder.y - hip.y };
      const arm = { x: elbow.x - shoulder.x, y: elbow.y - shoulder.y };
      const toChest = (arm.x * torso.y - arm.y * torso.x) * scene.forward;
      return degrees(Math.atan2(toChest, -(arm.x * torso.x + arm.y * torso.y)));
    }
    case "travel": {
      const now = at(def.point);
      const before = scene.rest ? pointOf(scene.rest, def.point, side) : null;
      const torso = referenceLength(frame, scene, ["shoulder", "hip"], side);
      return now && before && torso ? distance(now, before) / torso : null;
    }
    case "sideDiff": {
      const left = measure(def.of as SignalId, frame, "left", scene);
      const right = measure(def.of as SignalId, frame, "right", scene);
      return left === null || right === null ? null : Math.abs(left - right);
    }
  }
}

/** Two neighbouring places on a back never differ more than this; a weight or an arm behind it does. */
const BACK_STEP = 0.12;
const BACK_MOST = 0.55;
/** An elbow further behind the torso than this hides the back, in torso lengths. */
const ELBOW_BEHIND = 0.12;

/** The back is on the far side of the body from the chest, whichever way the person leans or lies. */
function backEdge(
  frame: Frame,
  side: Side,
  { low, high, minus }: Extract<SignalDef, { kind: "back" }>,
): number | null {
  const outline = frame.outline?.[side];
  const [shoulder, hip] = [pointOf(frame, "shoulder", side), pointOf(frame, "hip", side)];
  if (!outline || !shoulder || !hip) return null;
  // Someone who shows the left side looks to the left.
  const isLeftNearer = frame.world[11].z + frame.world[23].z < frame.world[12].z + frame.world[24].z;
  const torso = distance(shoulder, hip);
  const isHidden = SIDES.some((arm) => {
    const elbow = frame.points[indexOf("elbow", arm)];
    const [ux, uy] = [(shoulder.x - hip.x) / torso, (shoulder.y - hip.y) / torso];
    const toTheLeft = ((elbow.y - hip.y) * ux - (elbow.x - hip.x) * uy) / torso;
    return (isLeftNearer ? -toTheLeft : toTheLeft) > ELBOW_BEHIND;
  });
  if (isHidden) return null;
  const edge = isLeftNearer ? outline.right : outline.left;
  const between = (from: number, to: number) => edge.filter((_, i) => OUTLINE_AT[i] >= from - 1e-9 && OUTLINE_AT[i] <= to + 1e-9);
  // Places next to the wanted ones must fit too, or something else than the back is being measured.
  const known = between(Math.min(low, minus?.[0] ?? 1), high).filter((value): value is number => value !== null && value < BACK_MOST);
  if (known.length < between(Math.min(low, minus?.[0] ?? 1), high).length) return null;
  if (known.some((value, i) => i > 0 && Math.abs(value - known[i - 1]) > BACK_STEP)) return null;
  const mean = (values: Array<number | null>) => values.reduce<number>((sum, value) => sum + (value ?? 0), 0) / values.length;
  return mean(between(low, high)) - (minus ? mean(between(...minus)) : 0);
}

/** The side that the camera sees better. */
export function nearSide(frame: Frame): Side {
  const seen = (side: Side) =>
    (Object.keys(INDEX) as Part[]).reduce((sum, part) => sum + (frame.points[indexOf(part, side)]?.v ?? 0), 0);
  return seen("left") >= seen("right") ? "left" : "right";
}

/** Standing: where the face and feet point. Lying or bent over: towards the head. */
export function facing(frame: Frame, side: Side): 1 | -1 {
  const raw = (landmark: Landmark) => frame.points[indexOf(landmark, side)];
  const [shoulder, hip] = [raw("shoulder"), raw("hip")];
  const isFlat = Math.abs(shoulder.x - hip.x) > 1.2 * Math.abs(shoulder.y - hip.y);
  const direction = isFlat
    ? shoulder.x - hip.x
    : frame.points[NOSE].x - raw("ear").x + (raw("toe").x - raw("heel").x);
  return direction >= 0 ? 1 : -1;
}

/** Fewer metres between left and right than this say nothing about the direction. */
const MIN_WIDTH_M = 0.1;

/**
 * Where the person looks, in degrees: 0 at the camera, 90 or -90 to one side, 180 away from it.
 * Read from the model's depth. Filmed from known places it was off by 8 degrees on average.
 */
export function directionOf(frame: Frame, parts: ReadonlyArray<"shoulder" | "hip"> = ["shoulder", "hip"]): number | null {
  let [across, deep] = [0, 0];
  for (const part of parts) {
    const [left, right] = SIDES.map((side) => frame.world[indexOf(part, side)]);
    across += left.x - right.x;
    deep += left.z - right.z;
  }
  return Math.hypot(across, deep) < MIN_WIDTH_M * parts.length ? null : degrees(Math.atan2(deep, across));
}

/** The kind of view from which a direction is seen. */
export type Place = "front" | "diagonal" | "side" | "rear" | "back";
const PLACE_UP_TO: ReadonlyArray<readonly [number, Place]> = [[22, "front"], [65, "diagonal"], [118, "side"], [158, "rear"], [180, "back"]];
export const placeOf = (direction: number): Place =>
  PLACE_UP_TO.find(([most]) => Math.abs(direction) <= most)?.[1] ?? "back";

/** The direction in which a person stands for each recommended view. */
const DIRECTION: Partial<Record<CameraView, number>> = { front: 0, diagonal: 42, side: 90, head: 150, back: 180 };

/** Degrees to turn a person so that they are seen as the rules expect; the near side stays the near side. */
export function turnNeeded(direction: number, view: CameraView): number {
  const wanted = DIRECTION[view];
  return wanted === undefined ? 0 : (direction < 0 ? -wanted : wanted) - direction;
}

/**
 * Looks at the same body from another place: the height stays as in the picture, the rest comes from the
 * model's depth. This way one set of rules works wherever the phone stands.
 */
export function turnFrame(frame: Frame, by: number, scale: number | null = perMetre(frame)): Frame {
  if (by === 0 || scale === null) return frame;
  const [cos, sin] = [Math.cos((by * Math.PI) / 180), Math.sin((by * Math.PI) / 180)];
  const left = indexOf("hip", "left");
  const middle = (frame.points[left].x + frame.points[left + 1].x) / 2;
  const centre = (frame.world[left].x + frame.world[left + 1].x) / 2;
  const depth = (frame.world[left].z + frame.world[left + 1].z) / 2;
  const turn = (x: number, z: number) => ({ x: x * cos - z * sin, z: x * sin + z * cos });
  return {
    t: frame.t,
    // The edge of the back can only be seen from the side itself.
    outline: null,
    points: frame.points.map((point, i) => {
      const { x } = turn(point.x - middle, (frame.world[i].z - depth) * scale);
      return { ...point, x: middle + x };
    }),
    world: frame.world.map((point) => ({ ...point, ...turn(point.x - centre, point.z - depth) })),
  };
}

/** Average of several frames, used as the calibrated starting pose. */
export function averageFrame(frames: Frame[]): Frame {
  const mean = (pick: (frame: Frame) => Point[]): Point[] =>
    pick(frames[0]).map((_, i) => {
      const sum = { x: 0, y: 0, z: 0, v: 0 };
      for (const frame of frames) {
        const point = pick(frame)[i];
        sum.x += point.x;
        sum.y += point.y;
        sum.z += point.z;
        sum.v += point.v;
      }
      const n = frames.length;
      return { x: sum.x / n, y: sum.y / n, z: sum.z / n, v: sum.v / n };
    });
  return { t: frames[frames.length - 1].t, points: mean((f) => f.points), world: mean((f) => f.world) };
}

/** Adds the middle of the knuckles of both hands. */
function withHands(points: Point[]): Point[] {
  const hands = SIDES.map((_, side): Point => {
    const [a, b] = KNUCKLES.map((i) => points[i + side]);
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2, v: Math.min(a.v, b.v) };
  });
  return [...points, ...hands];
}

type RawPoint = { x: number; y: number; z: number; visibility?: number };

/** Model output (0-1 from the top left) to a frame. `aspect` is picture width / height. */
export function toFrame(t: number, landmarks: RawPoint[], world: RawPoint[], aspect: number, outline?: Frame["outline"]): Frame {
  return {
    t,
    outline,
    points: withHands(
      landmarks.map((p) => ({ x: p.x * aspect, y: 1 - p.y, z: p.z, v: isInside(p) ? (p.visibility ?? 0) : 0 })),
    ),
    world: withHands(world.map((p) => ({ x: p.x, y: -p.y, z: p.z, v: p.visibility ?? 0 }))),
  };
}

/** The model also guesses points outside the picture; those are never trusted. */
const isInside = (p: RawPoint) => p.x > -0.02 && p.x < 1.02 && p.y > -0.02 && p.y < 1.02;

/** One Euro filter: steady when the body is still, quick when it moves. */
export function createSmoother(minCutoff = 1.6, beta = 1.2) {
  let last: Frame | null = null;
  let speed: Array<{ x: number; y: number; z: number }[]> = [];
  const weight = (cutoff: number, dt: number) => {
    const r = 2 * Math.PI * cutoff * dt;
    return r / (r + 1);
  };
  const smooth = (now: Point[], before: Point[], velocity: { x: number; y: number; z: number }[], dt: number) =>
    now.map((point, i) => {
      const old = before[i];
      const v = velocity[i];
      const next = { ...point };
      for (const axis of ["x", "y", "z"] as const) {
        v[axis] += weight(1, dt) * ((point[axis] - old[axis]) / dt - v[axis]);
        next[axis] = old[axis] + weight(minCutoff + beta * Math.abs(v[axis]) * 4, dt) * (point[axis] - old[axis]);
      }
      return next;
    });
  return {
    push(frame: Frame): Frame {
      const dt = last ? (frame.t - last.t) / 1000 : 0;
      if (!last || dt <= 0 || dt > 0.6) {
        speed = [frame.points, frame.world].map((list) => list.map(() => ({ x: 0, y: 0, z: 0 })));
        last = frame;
        return frame;
      }
      last = {
        t: frame.t,
        points: smooth(frame.points, last.points, speed[0], dt),
        world: smooth(frame.world, last.world, speed[1], dt),
        outline: frame.outline,
      };
      return last;
    },
    reset() {
      last = null;
    },
  };
}
