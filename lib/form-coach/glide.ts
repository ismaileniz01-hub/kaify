import type { Point } from "./frame";

/** The drawn body is moved ahead by the time the model needed, but never further than this. */
const AHEAD_MS = 70;
/** Share of the way to the wanted place that is made within one 60th of a second. */
const EASE = 0.5;
const FRAME_MS = 1000 / 60;

/**
 * The model reads 15 to 30 pictures per second, the screen shows 60. This fills the gap: every joint glides
 * to where it is going, so the drawn body sticks to the real one instead of jumping behind it.
 */
export function createGlide() {
  let from: { t: number; points: Point[] } | null = null;
  let to: { t: number; points: Point[] } | null = null;
  let shown: Point[] | null = null;
  let shownAt = 0;
  return {
    push(points: Point[] | null, t: number) {
      if (!points) {
        from = to = shown = null;
        return;
      }
      from = to;
      to = { t, points };
    },
    at(now: number): Point[] | null {
      if (!to) return null;
      const { points, t } = to;
      const span = from ? t - from.t : 0;
      const ahead = from && span > 0 && span < 250 ? Math.min(AHEAD_MS, now - t) / span : 0;
      const wanted = points.map((point, i) => {
        const before = from?.points[i];
        return before ? { ...point, x: point.x + (point.x - before.x) * ahead, y: point.y + (point.y - before.y) * ahead } : point;
      });
      const last = shown;
      const share = 1 - (1 - EASE) ** (Math.min(200, now - shownAt) / FRAME_MS);
      shown = last
        ? wanted.map((point, i) => ({ ...point, x: last[i].x + (point.x - last[i].x) * share, y: last[i].y + (point.y - last[i].y) * share }))
        : wanted;
      shownAt = now;
      return shown;
    },
  };
}
