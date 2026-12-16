import type { LivePose } from "@/lib/form-coach/analyser";
import type { Line } from "@/lib/form-coach/body-lines";
import type { Point } from "@/lib/form-coach/frame";
import { SESSION_RULES } from "@/lib/form-coach/instruction";

/** Points between two others, added behind the body points. */
const NECK = 35;
const HEAD = 36;
const BONES: Line[] = [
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

type Color = readonly [number, number, number];
const CALM: Color = [94, 234, 212];
const WRONG: Color = [255, 77, 79];
const REACHED: Color = [74, 222, 128];

const css = (color: Color, alpha = 1) => `rgb(${color.join(" ")} / ${alpha})`;
const blend = (from: Color, to: Color, share: number) =>
  [0, 1, 2].map((i) => Math.round(from[i] + (to[i] - from[i]) * share)) as [number, number, number];
const keyOf = ([a, b]: Line) => (a < b ? `${a}-${b}` : `${b}-${a}`);
const middle = (a: Point, b: Point): Point => ({
  x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2, v: Math.max(a.v, b.v),
});
const isBone = new Set(BONES.map(keyOf));

/**
 * Draws the followed body: bones, joints and the angle of the joint that does the
 * work. The wrong part fades to thicker red lines and larger joints, so it is not
 * told by colour alone.
 */
export function createPainter() {
  const heat = new Map(BONES.map((line) => [keyOf(line), { line, value: 0 }]));
  let shownDegrees: number | null = null;

  return (canvas: HTMLCanvasElement, video: HTMLVideoElement, pose: LivePose | null, wrong: Line[], isMirrored: boolean) => {
    if (canvas.width !== video.videoWidth) canvas.width = video.videoWidth;
    if (canvas.height !== video.videoHeight) canvas.height = video.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    if (!pose) {
      shownDegrees = null;
      return;
    }
    context.lineCap = context.lineJoin = "round";
    // Same thickness on the screen for wide and tall pictures.
    const pixel = Math.max(canvas.width / (canvas.clientWidth || canvas.width), canvas.height / (canvas.clientHeight || canvas.height));
    const points = [...pose.points];
    points[NECK] = middle(points[11], points[12]);
    points[HEAD] = middle(points[7], points[8]);
    const at = (p: Point) => ({ x: p.x * canvas.height, y: (1 - p.y) * canvas.height });
    const sureness = (p: Point) => (p.v >= SESSION_RULES.minLandmarkConfidence ? 1 : p.v >= GUESSED ? 0.35 : 0);

    const red = new Set(wrong.map(keyOf));
    // Lines such as ear to shoulder appear only while they are wrong.
    for (const line of wrong) if (!heat.has(keyOf(line))) heat.set(keyOf(line), { line, value: 0 });
    const jointHeat = new Map<number, number>();
    for (const [key, entry] of [...heat].sort((a, b) => a[1].value - b[1].value)) {
      entry.value += ((red.has(key) ? 1 : 0) - entry.value) * 0.35;
      if (entry.value < 0.02) entry.value = 0;
      for (const i of entry.line) jointHeat.set(i, (jointHeat.get(i) ?? 0) + entry.value);
      if (entry.value === 0 && !isBone.has(key)) continue;
      const [a, b] = entry.line.map((i) => points[i]);
      const alpha = Math.min(sureness(a), sureness(b));
      if (alpha === 0) continue;
      const [from, to] = [at(a), at(b)];
      // The neck ends at the outline of the head.
      const end = entry.line[1] === HEAD ? 1 - HEAD_SIZE : 1;
      context.lineWidth = pixel * (4 + 5 * entry.value);
      context.strokeStyle = css(blend(CALM, WRONG, entry.value), alpha);
      context.beginPath();
      context.moveTo(from.x, from.y);
      context.lineTo(from.x + (to.x - from.x) * end, from.y + (to.y - from.y) * end);
      context.stroke();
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

    if (!pose.main) {
      shownDegrees = null;
      return;
    }
    const { main } = pose;
    shownDegrees = shownDegrees === null ? main.degrees : shownDegrees + (main.degrees - shownDegrees) * 0.5;
    const [a, joint, c] = [main.a, main.b, main.c].map((i) => at(points[i]));
    const start = Math.atan2(a.y - joint.y, a.x - joint.x);
    let turn = Math.atan2(c.y - joint.y, c.x - joint.x) - start;
    if (turn > Math.PI) turn -= 2 * Math.PI;
    if (turn < -Math.PI) turn += 2 * Math.PI;
    const isHot = (jointHeat.get(main.b) ?? 0) > 0.5;
    const color = isHot ? WRONG : main.progress >= 1 - SESSION_RULES.reachTolerance ? REACHED : CALM;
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
    context.fillStyle = isHot ? "#ffb4b4" : css(main.progress >= 1 - SESSION_RULES.reachTolerance ? REACHED : [255, 255, 255]);
    context.fillText(text, 0, 0);
    context.restore();
  };
}
