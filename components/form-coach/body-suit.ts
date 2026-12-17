import type { Line } from "@/lib/form-coach/body-lines";

/** Points between two others, added behind the body points. */
export const NECK = 35;
export const HEAD = 36;
const HIPS = 37;
const BELLY = 38;

export type Spot = { x: number; y: number; /** 0-1: how sure the model is. */ v: number };
export type Color = readonly [number, number, number];
export const css = (color: Color, alpha = 1) => `rgb(${color.join(" ")} / ${alpha})`;

/** Two points, the thickness of the body at both in metres, and how much the middle bulges. */
type Part = readonly [from: number, to: number, startRadius: number, endRadius: number, bulge?: number];
const TORSO: Part[] = [
  [11, 12, 0.068, 0.068],
  [23, 24, 0.088, 0.088],
  [NECK, BELLY, 0.112, 0.102],
  [BELLY, HIPS, 0.102, 0.108],
  [11, BELLY, 0.066, 0.06],
  [12, BELLY, 0.066, 0.06],
  [BELLY, 23, 0.06, 0.08],
  [BELLY, 24, 0.06, 0.08],
  [NECK, HEAD, 0.056, 0.052],
];
const LIMBS: Part[] = [
  [11, 13, 0.062, 0.043, 0.01], [13, 15, 0.045, 0.028, 0.007], [15, 33, 0.03, 0.036],
  [12, 14, 0.062, 0.043, 0.01], [14, 16, 0.045, 0.028, 0.007], [16, 34, 0.03, 0.036],
  [23, 25, 0.088, 0.056, 0.008], [25, 27, 0.057, 0.036, 0.014], [27, 31, 0.036, 0.03], [27, 29, 0.034, 0.034],
  [24, 26, 0.088, 0.056, 0.008], [26, 28, 0.057, 0.036, 0.014], [28, 32, 0.036, 0.03], [28, 30, 0.034, 0.034],
];
/** Usual lengths in metres. The longest one tells the size of the body; shorter ones point towards the camera. */
const LENGTHS: Array<readonly [number, number, number]> = [
  [11, 23, 0.5], [12, 24, 0.5], [23, 25, 0.42], [24, 26, 0.42], [25, 27, 0.41], [26, 28, 0.41], [11, 13, 0.29], [12, 14, 0.29], [11, 12, 0.36],
];
const HEAD_RADIUS = 0.098;
const HEAD_LENGTH = 0.128;
/** A part appears when both ends are seen this well, and stays until one is worse than the second number. */
const APPEARS = 0.5;
const GOES = 0.3;
const SIZE_HALF_MS = 250;

const middle = (a: Spot, b: Spot, share = 0.5): Spot => ({ x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share, v: Math.min(a.v, b.v) });

/** Puts the points between two others behind the points of the model. */
export function withMiddles(points: Spot[]): Spot[] {
  const all = [...points];
  all[NECK] = middle(points[11], points[12]);
  all[HEAD] = { ...middle(points[7], points[8]), v: Math.max(points[7].v, points[8].v) };
  all[HIPS] = middle(points[23], points[24]);
  all[BELLY] = middle(all[NECK], all[HIPS], 0.58);
  return all;
}

/** Length of one metre of this body in the units of the points. */
export function sizeOfBody(points: Spot[]): number {
  return Math.max(...LENGTHS.map(([a, b, metres]) =>
    Math.min(points[a].v, points[b].v) < GOES ? 0 : Math.hypot(points[a].x - points[b].x, points[a].y - points[b].y) / metres));
}

/** A rounded limb: thick at one end, thinner at the other. Always drawn in the same direction, so that parts add up. */
function limb(path: Path2D, a: Spot, b: Spot, ra: number, rb: number, bulge: number) {
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const [nx, ny] = [-Math.sin(angle), Math.cos(angle)];
  const [mx, my] = [a.x + (b.x - a.x) * 0.4, a.y + (b.y - a.y) * 0.4];
  // A curve only goes halfway to its control point, hence twice the bulge.
  const out = ra + (rb - ra) * 0.4 + bulge * 2;
  path.moveTo(a.x - nx * ra, a.y - ny * ra);
  path.quadraticCurveTo(mx - nx * out, my - ny * out, b.x - nx * rb, b.y - ny * rb);
  path.arc(b.x, b.y, rb, angle - Math.PI / 2, angle + Math.PI / 2);
  path.quadraticCurveTo(mx + nx * out, my + ny * out, a.x + nx * ra, a.y + ny * ra);
  path.arc(a.x, a.y, ra, angle + Math.PI / 2, angle + (3 * Math.PI) / 2);
  path.closePath();
}

export type SuitLook = {
  /** Upper and lower colour of the whole body. */
  top: Color;
  bottom: Color;
  /** 0-1: how much of the person is covered. */
  fill: number;
  /** Width of the bright edge. */
  edge: number;
  /** Parts in another colour, 0-1 strong. */
  marks: Array<{ line: Line; color: Color; strength: number }>;
  /** 0-1: a light that runs over the body from the feet to the head. Null: none. */
  sweep: number | null;
};

/**
 * Covers the whole body with one shining shape that follows every joint. It is made of the joints alone, so it costs
 * the model nothing and moves at the speed of the screen.
 */
export function createSuit() {
  const sheet = document.createElement("canvas");
  const layer = sheet.getContext("2d");
  const isOn = new Set<string>();
  let metre = 0;
  let last = 0;
  let used: [number, number, number, number] | null = null;

  /** `points` are places on `context`, completed by `withMiddles`. */
  return (context: CanvasRenderingContext2D, points: Spot[], look: SuitLook, now: number) => {
    if (!layer) return;
    const { width, height } = context.canvas;
    if (sheet.width !== width || sheet.height !== height) {
      [sheet.width, sheet.height] = [width, height];
      used = null;
    }
    if (used) layer.clearRect(...used);
    const wanted = sizeOfBody(points);
    if (wanted === 0) return;
    // The size of a person changes slowly; the length of a limb in the picture does not.
    metre = metre === 0 || now - last > 1_000 ? wanted : wanted + (metre - wanted) * 0.5 ** ((now - last) / (wanted > metre ? SIZE_HALF_MS / 3 : SIZE_HALF_MS * 8));
    last = now;

    const body = new Path2D();
    const arms: Path2D[] = [];
    const shown: Part[] = [];
    const add = (part: Part, isLimb: boolean) => {
      const [from, to, ra, rb, bulge = 0] = part;
      const key = `${from}-${to}`;
      const seen = Math.min(points[from].v, points[to].v);
      if (seen >= APPEARS) isOn.add(key);
      else if (seen < GOES) isOn.delete(key);
      if (!isOn.has(key)) return;
      shown.push(part);
      limb(body, points[from], points[to], ra * metre, rb * metre, bulge * metre);
      if (!isLimb) return;
      const own = new Path2D();
      limb(own, points[from], points[to], ra * metre, rb * metre, bulge * metre);
      arms.push(own);
    };
    for (const part of TORSO) add(part, false);
    for (const part of LIMBS) add(part, true);
    const [neck, head] = [points[NECK], points[HEAD]];
    if (head.v >= GOES) {
      const tilt = Math.atan2(head.y - neck.y, head.x - neck.x);
      body.moveTo(head.x + Math.cos(tilt) * HEAD_LENGTH * metre, head.y + Math.sin(tilt) * HEAD_LENGTH * metre);
      body.ellipse(head.x, head.y, HEAD_LENGTH * metre, HEAD_RADIUS * metre, tilt, 0, 2 * Math.PI);
    }
    if (shown.length === 0) return;

    const spots = [...new Set(shown.flatMap(([from, to]) => [from, to]))].map((i) => points[i]);
    const margin = 0.3 * metre;
    const [left, right] = [Math.min(...spots.map(({ x }) => x)) - margin, Math.max(...spots.map(({ x }) => x)) + margin];
    const [top, bottom] = [Math.min(...spots.map(({ y }) => y)) - margin, Math.max(...spots.map(({ y }) => y)) + margin];
    used = [left - 2, top - 2, right - left + 4, bottom - top + 4];
    const shade = (alpha: number) => {
      const gradient = layer.createLinearGradient(0, top, 0, bottom);
      gradient.addColorStop(0.1, css(look.top, alpha));
      gradient.addColorStop(0.9, css(look.bottom, alpha));
      return gradient;
    };

    layer.lineJoin = layer.lineCap = "round";
    layer.globalCompositeOperation = "source-over";
    // Edge and glow are drawn over everything, then the inside is cut out: only the outline of the whole body stays.
    for (const [wide, alpha] of [[9, 0.1], [5, 0.16], [2, 1]] as const) {
      layer.lineWidth = look.edge * wide;
      layer.strokeStyle = shade(alpha);
      layer.stroke(body);
    }
    layer.globalCompositeOperation = "destination-out";
    layer.fillStyle = "#000";
    layer.fill(body);
    layer.globalCompositeOperation = "destination-over";
    layer.fillStyle = shade(look.fill);
    layer.fill(body);

    layer.globalCompositeOperation = "source-atop";
    // Light along the middle of each part makes it look round.
    layer.strokeStyle = css([255, 255, 255], 0.13);
    for (const [from, to, ra] of shown) {
      for (const share of [1.1, 0.5]) {
        layer.lineWidth = ra * metre * share;
        layer.beginPath();
        layer.moveTo(points[from].x, points[from].y);
        layer.lineTo(points[to].x, points[to].y);
        layer.stroke();
      }
    }
    // An arm in front of the trunk stays visible as an arm.
    layer.lineWidth = look.edge * 0.9;
    layer.strokeStyle = css([255, 255, 255], 0.28);
    for (const own of arms) layer.stroke(own);

    const radiusOf = new Map(shown.flatMap(([from, to, ra, rb]) => [[from, ra], [to, rb]] as const));
    for (const { line: [from, to], color, strength } of look.marks) {
      const [a, b] = [points[from], points[to]];
      if (!a || !b || Math.min(a.v, b.v) < GOES) continue;
      const radius = Math.max(radiusOf.get(from) ?? 0.05, radiusOf.get(to) ?? 0.05) * metre;
      for (const [wide, alpha] of [[3.4, 0.22], [2.6, 0.3], [1.8, 0.5]] as const) {
        layer.lineWidth = radius * wide;
        layer.strokeStyle = css(color, alpha * strength);
        layer.beginPath();
        layer.moveTo(a.x, a.y);
        layer.lineTo(b.x, b.y);
        layer.stroke();
      }
    }
    if (look.sweep !== null) {
      const at = bottom - (bottom - top) * look.sweep;
      const band = 0.22 * metre;
      const light = layer.createLinearGradient(0, at - band, 0, at + band);
      light.addColorStop(0, "rgb(255 255 255 / 0)");
      light.addColorStop(0.5, "rgb(255 255 255 / 0.85)");
      light.addColorStop(1, "rgb(255 255 255 / 0)");
      layer.fillStyle = light;
      layer.fillRect(left, at - band, right - left, 2 * band);
    }

    const [x, y] = [Math.max(0, Math.floor(left)), Math.max(0, Math.floor(top))];
    const [w, h] = [Math.min(width, Math.ceil(right)) - x, Math.min(height, Math.ceil(bottom)) - y];
    if (w > 0 && h > 0) context.drawImage(sheet, x, y, w, h, x, y, w, h);
  };
}
