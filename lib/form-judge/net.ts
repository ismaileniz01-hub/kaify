import { CHANNELS, GLOBALS, STEPS, type Features } from "./features";
import { MEASURES, measure } from "./measures";

/** Weights of one small network, as small whole numbers with one scale per row. Written by the training script. */
export type Weights = { width: number; hidden: number; outputs: number; layers: Record<LayerId, Packed> };
type LayerId = "a.weight" | "a.bias" | "b.weight" | "b.bias" | "c.weight" | "c.bias" | "f.weight" | "f.bias" | "o.weight" | "o.bias" | "mx" | "sx" | "mg" | "sg";
type Packed = { rows: number; scales: number[]; data: string };

function unpack({ rows, scales, data }: Packed): Float32Array {
  const whole = Int8Array.from(atob(data), (char) => char.charCodeAt(0));
  const size = whole.length / rows;
  return Float32Array.from(whole, (value, i) => value * scales[Math.floor(i / size)]);
}

const relu = (values: Float32Array) => values.map((value) => (value > 0 ? value : 0));
const sigmoid = (value: number) => 1 / (1 + Math.exp(-value));

/** Slides `out` filters of `size` steps over `input`, which has `rows` rows of STEPS numbers. */
function slide(input: Float32Array, rows: number, weight: Float32Array, bias: Float32Array, size: number): Float32Array {
  const out = bias.length;
  const result = new Float32Array(out * STEPS);
  const reach = (size - 1) / 2;
  const sums = new Float64Array(STEPS);
  for (let o = 0; o < out; o++) {
    sums.fill(bias[o]);
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < size; k++) {
        const share = weight[(o * rows + r) * size + k];
        // Joints that a movement does not need have no weight at all.
        if (share === 0) continue;
        const shift = r * STEPS + k - reach;
        const end = Math.min(STEPS, STEPS + reach - k);
        for (let t = Math.max(0, reach - k); t < end; t++) sums[t] += share * input[shift + t];
      }
    }
    result.set(sums, o * STEPS);
  }
  return result;
}

function mix(input: Float32Array, weight: Float32Array, bias: Float32Array): Float32Array {
  return bias.map((start, o) => {
    let sum = start;
    for (let i = 0; i < input.length; i++) sum += input[i] * weight[o * input.length + i];
    return sum;
  });
}

/** The moment at which the network looks again by itself: the turn of the rep. */
const TURN = STEPS / 2 - 1;

/** Runs the network: first whether this is the movement at all, then one share of 0-1 per mistake. */
export function createNet(weights: Weights) {
  const { width } = weights;
  const w = Object.fromEntries(Object.entries(weights.layers).map(([id, packed]) => [id, unpack(packed)])) as Record<LayerId, Float32Array>;
  // Some networks were also shown what can be measured directly.
  const rows = w.mx.length;
  if (rows !== CHANNELS && rows !== CHANNELS + MEASURES) throw new Error("form-judge: wrong network");
  return ({ steps, globals }: Features): number[] => {
    if (steps.length !== CHANNELS * STEPS || globals.length !== GLOBALS) throw new Error("form-judge: wrong features");
    const shown = new Float32Array(rows * STEPS);
    shown.set(steps);
    if (rows > CHANNELS) shown.set(measure(steps), steps.length);
    const seen = shown.map((value, i) => {
      const row = Math.floor(i / STEPS);
      return (value - w.mx[row]) / w.sx[row];
    });
    // Next to every place: how far it is from where the rep began and ended. A lifted heel is small, but it is a change.
    const change = seen.map((value, i) => {
      const start = i - (i % STEPS);
      return 2 * value - seen[start] - seen[start + STEPS - 1];
    });
    const both = new Float32Array(seen.length * 2);
    both.set(seen);
    both.set(change, seen.length);
    const first = relu(slide(both, rows * 2, w["a.weight"], w["a.bias"], 1));
    const second = relu(slide(first, width, w["b.weight"], w["b.bias"], 5)).map((value, i) => value + first[i]);
    const third = relu(slide(second, width, w["c.weight"], w["c.bias"], 3));
    const summary = new Float32Array(width * 3 + GLOBALS);
    for (let r = 0; r < width; r++) {
      const row = third.subarray(r * STEPS, (r + 1) * STEPS);
      summary[r] = row.reduce((sum, value) => sum + value, 0) / STEPS;
      summary[width + r] = row.reduce((most, value) => Math.max(most, value), -Infinity);
      summary[width * 2 + r] = row[TURN];
    }
    globals.forEach((value, i) => (summary[width * 3 + i] = (value - w.mg[i]) / w.sg[i]));
    return [...mix(relu(mix(summary, w["f.weight"], w["f.bias"])), w["o.weight"], w["o.bias"])].map(sigmoid);
  };
}
