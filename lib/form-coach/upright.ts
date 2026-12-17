import type { Box } from "./focus";

/** How the picture is turned before the model sees it: not at all, or so that a head on the left (1) or right (-1) ends up at the top. */
export type Turn = 0 | 1 | -1;

type Spot = { x: number; y: number };

const NOSE = 0;
const HIPS = [23, 24];
/** Nobody found for this long: look at the picture another way. */
const TRY_MS = 700;

/**
 * The pose model was trained on upright people and often loses someone on a
 * bench. This decides how to turn the picture so that the head is at the top.
 */
export function createTurner() {
  let turn: Turn = 0;
  let since: number | null = null;
  return {
    turn: (): Turn => turn,
    set(next: Turn) {
      turn = next;
      since = null;
    },
    /** Tell it what was found in the turned picture. Places are 0-1 from the top left of the turned picture, `aspect` is its width / height. */
    found(points: Spot[] | null, aspect: number, t: number) {
      if (!points) {
        since ??= t;
        if (t - since < TRY_MS) return;
        since = t;
        turn = turn === 0 ? 1 : turn === 1 ? -1 : 0;
        return;
      }
      since = null;
      const across = (points[NOSE].x - (points[HIPS[0]].x + points[HIPS[1]].x) / 2) * aspect;
      const down = points[NOSE].y - (points[HIPS[0]].y + points[HIPS[1]].y) / 2;
      if (turn === 0) {
        if (Math.abs(across) > 1.2 * Math.abs(down)) turn = across < 0 ? 1 : -1;
      } else if (down > 1.2 * Math.abs(across)) {
        turn = turn === 1 ? -1 : 1;
      } else if (Math.abs(across) > 1.2 * Math.abs(down)) {
        // Lying across the turned picture means sitting or standing in the real one.
        turn = 0;
      }
    },
  };
}

/** A place in the turned picture, as a place in the real one. */
export function turnBack<T extends Spot>(point: T, turn: Turn): T {
  if (turn === 0) return point;
  return turn === 1 ? { ...point, x: point.y, y: 1 - point.x } : { ...point, x: 1 - point.y, y: point.x };
}

/** The same for directions in metres, whose origin is the hip. */
export function turnBackInSpace<T extends Spot>(point: T, turn: Turn): T {
  if (turn === 0) return point;
  return turn === 1 ? { ...point, x: point.y, y: -point.x } : { ...point, x: -point.y, y: point.x };
}

/** What is hidden from the model is painted in this. */
const HIDDEN = "#6b6b6b";

/** Places are 0-1 from the top left of the real picture. */
export type Shown = {
  /** Only this part is shown. */
  only: Box | null;
  /** Parts that are covered. */
  covered: Box[];
  /** Shown even where it is covered. */
  keep: Box | null;
};

/** Draws the picture turned and no larger than needed. */
export function drawTurned(
  canvas: HTMLCanvasElement | OffscreenCanvas, source: CanvasImageSource, width: number, height: number, turn: Turn, longest: number, shown: Shown,
) {
  const scale = Math.min(1, longest / Math.max(width, height));
  const [w, h] = [Math.round(width * scale), Math.round(height * scale)];
  const [across, down] = turn === 0 ? [w, h] : [h, w];
  if (canvas.width !== across || canvas.height !== down) Object.assign(canvas, { width: across, height: down });
  const context = canvas.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (!context) return;
  if (turn === 0) context.setTransform(1, 0, 0, 1, 0, 0);
  else context.setTransform(0, turn, -turn, 0, turn === 1 ? h : 0, turn === 1 ? 0 : w);
  const part = ({ left, top, right, bottom }: Box) => {
    const [x, y, wide, high] = [left, top, right - left, bottom - top];
    if (wide <= 0 || high <= 0) return;
    context.drawImage(source, x * width, y * height, wide * width, high * height, x * w, y * h, wide * w, high * h);
  };
  context.fillStyle = HIDDEN;
  if (shown.only) {
    context.fillRect(0, 0, w, h);
    part(shown.only);
  } else {
    context.drawImage(source, 0, 0, w, h);
  }
  for (const { left, top, right, bottom } of shown.covered) context.fillRect(left * w, top * h, (right - left) * w, (bottom - top) * h);
  if (shown.keep && shown.covered.length > 0) part(shown.keep);
}
