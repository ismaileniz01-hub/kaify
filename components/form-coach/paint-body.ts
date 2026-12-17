import type { LivePose } from "@/lib/form-coach/analyser";
import type { Line } from "@/lib/form-coach/body-lines";
import type { Box } from "@/lib/form-coach/focus";
import type { Point } from "@/lib/form-coach/frame";
import { SESSION_RULES } from "@/lib/form-coach/instruction";

/** Points between two others, added behind the body points. */
export const NECK = 35;
export const HEAD = 36;
export const BONES: Line[] = [
  [11, 12], [11, 23], [12, 24], [23, 24],
  [11, 13], [13, 15], [15, 33], [12, 14], [14, 16], [16, 34],
  [23, 25], [25, 27], [27, 29], [29, 31], [31, 27], [24, 26], [26, 28], [28, 30], [30, 32], [32, 28],
  [NECK, HEAD],
];
const JOINTS = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
const SMALL_JOINTS = [29, 30, 31, 32, 33, 34];
const HEAD_SIZE = 0.5;
/** A joint the model is not sure about is drawn faintly, one it only guesses is not drawn. */
const GUESSED = 0.3;
/** One of these draws the path of the weight: the one that travels the most. */
const TRACED = [15, 16, 11, 12, 27, 28];
const TRACE_MS = 1_100;
/** Shorter ways, in picture heights, are no path but trembling. */
const TRACE_MIN = 0.06;
const PULSE_MS = 600;
const FRAME_FADE_MS = 700;

type Color = readonly [number, number, number];
const CALM: Color = [94, 234, 212];
const WRONG: Color = [255, 77, 79];
const UNTIDY: Color = [255, 190, 80];
const REACHED: Color = [74, 222, 128];

/** Everything that is drawn over one picture. */
export type Scene = {
  points: Point[] | null;
  main: LivePose["main"];
  /** 0-1: how much of the wait for a still body is over. */
  ready: number;
  isRunning: boolean;
  reps: number;
  wrong: Line[];
  /** Untidy for the first time. */
  soft: Line[];
  /** The surroundings of the person; the others in the picture are darkened. Null: nobody else is there. */
  spotlight: Box | null;
  isMirrored: boolean;
  now: number;
  /** The person asked for less motion. */
  isCalm: boolean;
};

const css = (color: Color, alpha = 1) => `rgb(${color.join(" ")} / ${alpha})`;
const blend = (from: Color, to: Color, share: number) =>
  [0, 1, 2].map((i) => Math.round(from[i] + (to[i] - from[i]) * share)) as [number, number, number];
const keyOf = ([a, b]: Line) => (a < b ? `${a}-${b}` : `${b}-${a}`);
const middle = (a: Point, b: Point): Point => ({
  x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2, v: Math.max(a.v, b.v),
});
const isBone = new Set(BONES.map(keyOf));
/** Moves `from` towards `to`, at the same speed however many pictures per second are drawn. */
const ease = (from: number, to: number, ms: number, halfMs: number) => to + (from - to) * 0.5 ** (ms / halfMs);

/**
 * Draws the followed body: bones, joints, the path of the weight and the angle of the joint that does the
 * work. The wrong part fades to thicker red lines and larger joints, so it is not told by colour alone.
 */
export function createPainter() {
  const heat = new Map(BONES.map((line) => [keyOf(line), { line, value: 0, warmth: 0 }]));
  let shownDegrees: number | null = null;
  let last = 0;
  let traces: Array<{ t: number; points: Array<{ x: number; y: number }> }> = [];
  let light: Box | null = null;
  let dark = 0;
  let reps = 0;
  let pulseAt = -Infinity;
  let startedAt: number | null = null;
  let ready = 0;

  return (canvas: HTMLCanvasElement, video: HTMLVideoElement, scene: Scene) => {
    const { main, now, isRunning, isMirrored, isCalm } = scene;
    const ms = Math.min(200, now - last);
    last = now;
    if (canvas.width !== video.videoWidth) canvas.width = video.videoWidth;
    if (canvas.height !== video.videoHeight) canvas.height = video.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    if (isRunning) startedAt ??= now;
    if (scene.reps > reps) pulseAt = now;
    reps = scene.reps;
    ready = scene.ready > ready ? ease(ready, scene.ready, ms, 60) : scene.ready;

    darken(context, scene.spotlight, ms);
    if (!scene.points) {
      shownDegrees = null;
      traces = [];
      return;
    }
    context.lineCap = context.lineJoin = "round";
    // Same thickness on the screen for wide and tall pictures.
    const pixel = Math.max(canvas.width / (canvas.clientWidth || canvas.width), canvas.height / (canvas.clientHeight || canvas.height));
    const points = [...scene.points];
    points[NECK] = middle(points[11], points[12]);
    points[HEAD] = middle(points[7], points[8]);
    const at = (p: Point) => ({ x: p.x * canvas.height, y: (1 - p.y) * canvas.height });
    const sureness = (p: Point) => (p.v >= SESSION_RULES.minLandmarkConfidence ? 1 : p.v >= GUESSED ? 0.35 : 0);

    const sinceStart = startedAt === null ? 0 : now - startedAt;
    if (sinceStart < FRAME_FADE_MS) corners(context, points.filter((p) => sureness(p) > 0).map(at), pixel, sinceStart / FRAME_FADE_MS);
    if (isRunning && !isCalm) trace(context, points, at, pixel, now);

    const red = new Set(scene.wrong.map(keyOf));
    const amber = new Set(scene.soft.map(keyOf));
    // Lines such as ear to shoulder appear only while they are wrong.
    for (const line of [...scene.wrong, ...scene.soft]) {
      if (!heat.has(keyOf(line))) heat.set(keyOf(line), { line, value: 0, warmth: 0 });
    }
    const jointHeat = new Map<number, number>();
    for (const [key, entry] of [...heat].sort((a, b) => a[1].value - b[1].value)) {
      entry.value = ease(entry.value, red.has(key) ? 1 : 0, ms, 80);
      entry.warmth = ease(entry.warmth, amber.has(key) && !red.has(key) ? 1 : 0, ms, 120);
      if (entry.value < 0.02) entry.value = 0;
      if (entry.warmth < 0.02) entry.warmth = 0;
      for (const i of entry.line) jointHeat.set(i, (jointHeat.get(i) ?? 0) + entry.value);
      if (entry.value + entry.warmth === 0 && !isBone.has(key)) continue;
      const [a, b] = entry.line.map((i) => points[i]);
      const alpha = Math.min(sureness(a), sureness(b));
      if (alpha === 0) continue;
      const [from, to] = [at(a), at(b)];
      // The neck ends at the outline of the head.
      const end = entry.line[1] === HEAD ? 1 - HEAD_SIZE : 1;
      const stroke = (width: number, color: string) => {
        context.lineWidth = pixel * width;
        context.strokeStyle = color;
        context.beginPath();
        context.moveTo(from.x, from.y);
        context.lineTo(from.x + (to.x - from.x) * end, from.y + (to.y - from.y) * end);
        context.stroke();
      };
      const color = blend(blend(CALM, UNTIDY, entry.warmth), WRONG, entry.value);
      const width = 4 + 5 * entry.value + 1.5 * entry.warmth;
      // A wide faint line below it glows, at a fraction of the price of a real blur.
      stroke(width * 2.6, css(color, alpha * 0.16));
      stroke(width, css(color, alpha));
    }

    if (sureness(points[HEAD]) > 0) {
      const [neck, head] = [at(points[NECK]), at(points[HEAD])];
      context.lineWidth = pixel * 3;
      context.strokeStyle = css(CALM, sureness(points[HEAD]));
      context.beginPath();
      context.arc(head.x, head.y, Math.hypot(head.x - neck.x, head.y - neck.y) * HEAD_SIZE, 0, 2 * Math.PI);
      context.stroke();
    }

    const dot = (i: number, size: number) => {
      const alpha = sureness(points[i]);
      if (alpha === 0) return;
      const { x, y } = at(points[i]);
      // A joint between two wrong lines is the one to correct, so it grows the most.
      const hot = jointHeat.get(i) ?? 0;
      context.beginPath();
      context.arc(x, y, pixel * (size + 2.5 * hot), 0, 2 * Math.PI);
      context.fillStyle = css([255, 255, 255], alpha);
      context.fill();
      context.lineWidth = pixel * (2.5 + hot);
      context.strokeStyle = css(blend([13, 148, 136], WRONG, Math.min(1, hot)), alpha);
      context.stroke();
    };
    for (const i of SMALL_JOINTS) dot(i, 2.5);
    for (const i of JOINTS) dot(i, 5);

    if (!main) {
      shownDegrees = null;
      return;
    }
    shownDegrees = shownDegrees === null ? main.degrees : ease(shownDegrees, main.degrees, ms, 50);
    const [a, joint, c] = [main.a, main.b, main.c].map((i) => at(points[i]));
    const pulse = (now - pulseAt) / PULSE_MS;
    if (pulse < 1 && !isCalm) {
      // A ring runs out from the working joint: this rep counted.
      context.beginPath();
      context.arc(joint.x, joint.y, pixel * (24 + 90 * (1 - (1 - pulse) ** 3)), 0, 2 * Math.PI);
      context.lineWidth = pixel * 7 * (1 - pulse);
      context.strokeStyle = css(REACHED, 0.9 * (1 - pulse));
      context.stroke();
    }
    const start = Math.atan2(a.y - joint.y, a.x - joint.x);
    let turn = Math.atan2(c.y - joint.y, c.x - joint.x) - start;
    if (turn > Math.PI) turn -= 2 * Math.PI;
    if (turn < -Math.PI) turn += 2 * Math.PI;
    const isHot = (jointHeat.get(main.b) ?? 0) > 0.5;
    const isReached = main.progress >= 1 - SESSION_RULES.reachTolerance;
    const color = isHot ? WRONG : isReached ? REACHED : CALM;
    const radius = pixel * 24;
    context.beginPath();
    context.moveTo(joint.x, joint.y);
    context.arc(joint.x, joint.y, radius, start, start + turn, turn < 0);
    context.closePath();
    context.fillStyle = css(color, 0.35);
    context.fill();
    context.beginPath();
    context.arc(joint.x, joint.y, radius, start, start + turn, turn < 0);
    context.lineWidth = pixel * 3;
    context.strokeStyle = css(color);
    context.stroke();
    dot(main.b, 6);

    // The number stands on the free side of the joint.
    const away = start + turn / 2 + Math.PI;
    const keepInside = (value: number, size: number) => Math.min(size - pixel * 30, Math.max(pixel * 30, value));
    context.save();
    context.translate(
      keepInside(joint.x + Math.cos(away) * pixel * 42, canvas.width),
      keepInside(joint.y + Math.sin(away) * pixel * 42, canvas.height),
    );
    if (isMirrored) context.scale(-1, 1);
    context.font = `700 ${pixel * 24}px system-ui, sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.lineWidth = pixel * 5;
    context.strokeStyle = "rgb(0 0 0 / 0.75)";
    const text = `${Math.round(shownDegrees)}°`;
    context.strokeText(text, 0, 0);
    context.fillStyle = isHot ? "#ffb4b4" : css(isReached ? REACHED : [255, 255, 255]);
    context.fillText(text, 0, 0);
    context.restore();
  };

  /** Everybody else stands in the dark. */
  function darken(context: CanvasRenderingContext2D, wanted: Box | null, ms: number) {
    const { width, height } = context.canvas;
    dark = ease(dark, wanted ? 1 : 0, ms, 160);
    if (dark < 0.02) {
      light = wanted;
      return;
    }
    if (wanted) {
      const from = light ?? wanted;
      const side = (key: keyof Box) => ease(from[key], wanted[key], ms, 120);
      light = { left: side("left"), top: side("top"), right: side("right"), bottom: side("bottom") };
    }
    if (!light) return;
    const [x, y, w, h] = [light.left * width, light.top * height, (light.right - light.left) * width, (light.bottom - light.top) * height];
    const round = Math.min(w, h) * 0.12;
    // Three steps look like a soft edge and cost nothing.
    for (const grow of [0, 1, 2]) {
      const by = grow * height * 0.02;
      context.beginPath();
      context.rect(0, 0, width, height);
      context.roundRect(x - by, y - by, w + 2 * by, h + 2 * by, round + by);
      context.fillStyle = `rgb(4 3 10 / ${0.26 * dark})`;
      context.fill("evenodd");
    }
  }

  /** Corners around the found body. They fill while the person stands still and turn green when the set begins. */
  function corners(context: CanvasRenderingContext2D, spots: Array<{ x: number; y: number }>, pixel: number, gone: number) {
    if (spots.length < 6) return;
    const margin = pixel * (22 + 26 * gone);
    const [xs, ys] = [spots.map(({ x }) => x), spots.map(({ y }) => y)];
    const [left, right] = [Math.min(...xs) - margin, Math.max(...xs) + margin];
    const [top, bottom] = [Math.min(...ys) - margin, Math.max(...ys) + margin];
    const long = Math.min(right - left, bottom - top) * 0.22;
    const isOn = gone > 0;
    const draw = (reach: number, color: string) => {
      context.beginPath();
      for (const [x, y, dx, dy] of [[left, top, 1, 1], [right, top, -1, 1], [right, bottom, -1, -1], [left, bottom, 1, -1]]) {
        context.moveTo(x + dx * reach, y);
        context.lineTo(x, y);
        context.lineTo(x, y + dy * reach);
      }
      context.lineWidth = pixel * 5;
      context.strokeStyle = color;
      context.stroke();
    };
    draw(long, css(isOn ? REACHED : [255, 255, 255], isOn ? 1 - gone : 0.45));
    if (!isOn && ready > 0.03) draw(long * ready, css(REACHED));
  }

  /** The way of the weight in the last second. */
  function trace(
    context: CanvasRenderingContext2D, points: Point[], at: (p: Point) => { x: number; y: number }, pixel: number, now: number,
  ) {
    traces = [...traces.filter(({ t }) => now - t < TRACE_MS), { t: now, points: TRACED.map((i) => at(points[i])) }];
    let best = -1;
    let most = TRACE_MIN * context.canvas.height;
    for (const [k, i] of TRACED.entries()) {
      if (points[i].v < SESSION_RULES.minLandmarkConfidence) continue;
      const [xs, ys] = [traces.map((one) => one.points[k].x), traces.map((one) => one.points[k].y)];
      const way = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
      // Hands first: they hold the weight.
      if (way > most * (k < 2 ? 1 : 1.6)) [best, most] = [k, way];
    }
    if (best < 0) return;
    for (let n = 1; n < traces.length; n++) {
      const [from, to] = [traces[n - 1].points[best], traces[n].points[best]];
      const share = 1 - (now - traces[n].t) / TRACE_MS;
      context.beginPath();
      context.moveTo(from.x, from.y);
      context.lineTo(to.x, to.y);
      context.lineWidth = pixel * (1 + 7 * share);
      context.strokeStyle = css(CALM, 0.55 * share);
      context.stroke();
    }
  }
}
