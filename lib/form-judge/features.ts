import type { Frame, Point } from "@/lib/form-coach/frame";
import { L, midOf, type Build } from "./body";
import type { Limb } from "./moves";
import type { Swing } from "./swings";

/** The nose, both ears and every pair that the movements need. */
const PAIRS = [7, L.shoulder, L.elbow, L.wrist, L.hip, L.knee, L.ankle, L.heel, L.toe];
const JOINTS = [0, ...PAIRS.flatMap((left) => [left, left + 1])];
/** The same list with left and right exchanged. */
const MIRRORED = [0, ...PAIRS.flatMap((left) => [left + 1, left])];

/** Moments per rep: half of them on the way out, half on the way back. The first and the last are the rests around it. */
export const STEPS = 20;
/** Per joint three places in space and two in the picture, then the path of the hips in the picture. */
export const CHANNELS = JOINTS.length * 5 + 2;
export const GLOBALS = 6;

/** What the model sees of one rep: `steps` is CHANNELS rows of STEPS numbers, `globals` belong to the whole rep. */
export type Features = { steps: Float32Array; globals: Float32Array };

/**
 * How far the heels came up against the toes between the start and the turn of a rep, in trunk lengths: the smaller of
 * what the picture and what space say. A real foot on the floor stays near or below 0.
 */
export function heelRise({ steps }: Features): number {
  const first = JOINTS.indexOf(L.heel);
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  const rise = (channel: number) => {
    const height = (k: number) =>
      mean([0, 1].map((side) => steps[((first + side) * 5 + channel) * STEPS + k] - steps[((first + 2 + side) * 5 + channel) * STEPS + k]));
    return mean([7, 8, 9, 10, 11].map(height)) - mean([0, 1, STEPS - 2, STEPS - 1].map(height));
  };
  return Math.min(rise(1), rise(4));
}

/** How far both feet left the floor of the picture during a rep, in trunk lengths. From about 0.1 on they were lifted. */
export function feetRise({ steps }: Features): number {
  const first = JOINTS.indexOf(L.ankle);
  const rise = (side: number) => {
    const height = (k: number) => steps[((first + side) * 5 + 4) * STEPS + k] + steps[(CHANNELS - 1) * STEPS + k];
    const rest = [0, 1, STEPS - 2, STEPS - 1].reduce((sum, k) => sum + height(k), 0) / 4;
    return Math.max(...Array.from({ length: STEPS - 6 }, (_, k) => height(k + 3))) - rest;
  };
  return Math.min(rise(0), rise(1));
}

/** How much the shoulders sink towards the hips on the way up, in trunk lengths of the picture: the hips come up first. */
export function hipsLead({ steps }: Features): number {
  const [shoulder, hip] = [L.shoulder, L.hip].map((joint) => JOINTS.indexOf(joint));
  const height = (joint: number, k: number) => (steps[(joint * 5 + 4) * STEPS + k] + steps[((joint + 1) * 5 + 4) * STEPS + k]) / 2;
  const tall = (k: number) => height(shoulder, k) - height(hip, k);
  const turn = STEPS / 2 - 1;
  return tall(turn) - Math.min(...Array.from({ length: 7 }, (_, k) => tall(turn + 2 + k)));
}

/** How far the arms point to the front at the turn, in degrees: 0 is exactly to the side. */
export function armsForward({ steps }: Features): number {
  const [shoulder, wrist] = [L.shoulder, L.wrist].map((joint) => JOINTS.indexOf(joint));
  const turn = STEPS / 2 - 1;
  const at = (joint: number, channel: number) => steps[(joint * 5 + channel) * STEPS + turn];
  const forward = (side: number) =>
    Math.atan2(at(wrist + side, 2) - at(shoulder + side, 2), Math.abs(at(wrist + side, 0) - at(shoulder + side, 0)));
  return (-(forward(0) + forward(1)) * 90) / Math.PI;
}

/** How much of the trunk stands upright when a rep begins: 1 on a chair or on the feet, about 0 on the floor. */
export function trunkUp({ steps }: Features): number {
  const first = JOINTS.indexOf(L.shoulder);
  return ([0, 1].reduce((sum, side) => sum + steps[((first + side) * 5 + 1) * STEPS + 1], 0)) / 2;
}

/** The picture between two others. */
function between(frames: Frame[], t: number, key: "points" | "world"): Point[] {
  let i = frames.findIndex((frame) => frame.t >= t);
  if (i < 0) i = frames.length - 1;
  const [a, b] = [frames[Math.max(0, i - 1)], frames[i]];
  const share = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 1;
  return b[key].map((point, k) => ({
    x: a[key][k].x + (point.x - a[key][k].x) * share,
    y: a[key][k].y + (point.y - a[key][k].y) * share,
    z: a[key][k].z + (point.z - a[key][k].z) * share,
    v: point.v,
  }));
}

/**
 * Describes one rep independent of size, place and speed. In space the person is turned to face the camera, so the
 * same movement gives the same numbers from every side; the picture itself is added because it is more exact.
 * The right arm is mirrored, so one model judges both.
 */
export function describe(frames: Frame[], swing: Swing, build: Build, limb: Limb): Features {
  const flip = limb === "right" ? -1 : 1;
  const joints = limb === "right" ? MIRRORED : JOINTS;
  const steps = new Float32Array(CHANNELS * STEPS);
  const half = STEPS / 2;
  const size = Math.hypot(build.sin, build.cos) || 1;
  const [sin, cos] = [build.sin / size, build.cos / size];
  const picture = build.torso * build.scale;
  const begin = midOf(between(frames, swing.from, "points"), L.hip);
  // Over at the top the way back is still to come: the way out, played backwards, stands for it.
  // Otherwise it begins when the person leaves the top, because standing there is no part of either way.
  const leave = swing.isHeld ? swing.top : (swing.leave ?? swing.top);
  const ended = swing.isHeld ? 2 * swing.top - swing.from : swing.to;
  const onWayBack = (t: number) => (swing.isHeld ? 2 * swing.top - t : t);
  for (let k = 0; k < STEPS; k++) {
    const t = k === 0 ? swing.rest[0] : k === STEPS - 1 ? swing.rest[1] : k < half
      ? swing.from + ((swing.top - swing.from) * k) / (half - 1)
      : onWayBack(leave + ((ended - leave) * (k - half + 1)) / half);
    const [points, world] = [between(frames, t, "points"), between(frames, t, "world")];
    const [hips, centre] = [midOf(points, L.hip), midOf(world, L.hip)];
    let row = 0;
    const put = (value: number) => {
      steps[row * STEPS + k] = value;
      row += 1;
    };
    for (const i of joints) {
      const [x, z] = [world[i].x - centre.x, world[i].z - centre.z];
      put((flip * (x * cos + z * sin)) / build.torso);
      put((world[i].y - centre.y) / build.torso);
      put((z * cos - x * sin) / build.torso);
      put((flip * (points[i].x - hips.x)) / picture);
      put((points[i].y - hips.y) / picture);
    }
    put((flip * (hips.x - begin.x)) / picture);
    put((hips.y - begin.y) / picture);
  }
  const seconds = (ms: number) => Math.log(Math.max(0.1, ms / 1000));
  return {
    steps,
    globals: Float32Array.from([
      flip * sin, cos, seconds(swing.top - swing.from), seconds(ended - leave), swing.low, swing.high,
    ]),
  };
}
