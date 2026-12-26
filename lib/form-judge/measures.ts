import { CHANNELS, STEPS } from "./features";

/** Places in the list of joints of features.ts, always the left one; the right one follows. */
const [SHOULDER, ELBOW, WRIST, HIP, KNEE, ANKLE] = [3, 5, 7, 9, 11, 13];
/** Rows that are added to the features of a rep. */
export const MEASURES = 14;
/** From the side the shoulders cover each other, so their width is no measure any more. */
const NARROWEST = 0.3;
const SHORTEST = 0.05;
const MOST = 6;

const limited = (value: number) => Math.min(MOST, Math.max(-MOST, value));

/**
 * What the picture says directly about somebody on their hands: heights above the hands and widths, in shoulder widths,
 * and how straight each arm is. From the front these are more exact than anything measured in trunk lengths, because
 * the trunk points at the camera.
 */
export function measure(steps: Float32Array): Float32Array {
  const at = (joint: number, channel: number, k: number) => steps[(joint * 5 + channel) * STEPS + k];
  const gap = (a: number, b: number, k: number) => Math.hypot(at(a, 3, k) - at(b, 3, k), at(a, 4, k) - at(b, 4, k));
  let width = 0;
  for (let k = 0; k < STEPS; k++) width += gap(SHOULDER, SHOULDER + 1, k) / STEPS;
  width = Math.max(NARROWEST, width);
  /** The angle in an elbow, from the picture (channels 3 and 4) or from space (0 to 2). */
  const bend = (side: number, channels: readonly number[], k: number) => {
    const [upper, lower] = [SHOULDER, WRIST].map((end) => channels.map((c) => at(end + side, c, k) - at(ELBOW + side, c, k)));
    const lengths = Math.max(1e-6, Math.hypot(...upper) * Math.hypot(...lower));
    return Math.acos(Math.min(1, Math.max(-1, upper.reduce((sum, value, i) => sum + value * lower[i], 0) / lengths)));
  };
  const result = new Float32Array(MEASURES * STEPS);
  for (let k = 0; k < STEPS; k++) {
    const height = (joint: number) => (at(joint, 4, k) + at(joint + 1, 4, k)) / 2;
    const above = (joint: number) => (height(joint) - height(WRIST)) / width;
    const apart = (joint: number) => Math.abs(at(joint, 3, k) - at(joint + 1, 3, k)) / width;
    const arm = (side: number) => [
      bend(side, [3, 4], k),
      bend(side, [0, 1, 2], k),
      (at(SHOULDER + side, 4, k) - at(WRIST + side, 4, k)) / Math.max(SHORTEST, gap(SHOULDER + side, ELBOW + side, k) + gap(ELBOW + side, WRIST + side, k)),
    ];
    const rows = [above(SHOULDER), above(HIP), (height(HIP) - height(SHOULDER)) / width, above(ELBOW), above(KNEE), above(ANKLE), apart(ELBOW), apart(WRIST), ...arm(0), ...arm(1)];
    rows.forEach((value, row) => (result[row * STEPS + k] = limited(value)));
  }
  return result;
}

/** How straight the arms are where a rep begins or ends, in degrees: the mean of both, each at its straightest. */
export function armsStraight(steps: Float32Array): number {
  if (steps.length !== CHANNELS * STEPS) throw new Error("form-judge: wrong features");
  const place = (joint: number, k: number) => [0, 1, 2].map((c) => steps[(joint * 5 + c) * STEPS + k]);
  const straightest = (side: number) =>
    Math.max(...[0, 1, STEPS - 2, STEPS - 1].map((k) => {
      const [shoulder, elbow, wrist] = [SHOULDER, ELBOW, WRIST].map((joint) => place(joint + side, k));
      const [upper, lower] = [shoulder, wrist].map((end) => end.map((value, i) => value - elbow[i]));
      const cosine = upper.reduce((sum, value, i) => sum + value * lower[i], 0) / Math.max(1e-9, Math.hypot(...upper) * Math.hypot(...lower));
      return (Math.acos(Math.min(1, Math.max(-1, cosine))) * 180) / Math.PI;
    }));
  return (straightest(0) + straightest(1)) / 2;
}
