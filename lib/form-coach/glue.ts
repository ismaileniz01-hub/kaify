import type { Frame, Point } from "@/lib/form-coach/frame";
import { createTracker } from "@/lib/form-coach/tracker";

/** The picture is shown this much later at most. Nobody two metres away sees that, but everybody sees a body beside its person. */
const MOST_BEHIND_MS = 280;
const LEAST_BEHIND_MS = 30;
/** So many readings tell how long a reading takes. */
const PACE_OF = 12;
const EASE = 0.12;
/** The body stays drawn over a gap this long: a person does not vanish because one picture was bad. */
const HOLD_MS = 900;
/** After this long without a reading it is drawn faintly. */
const FAINT_MS = 400;
const FAINT = 0.35;
/** A joint that was seen well a moment ago is still there. */
const JOINT_MS = 500;
const SEEN = 0.5;
/** Below the first distance (picture heights) a joint only trembles and is smoothed, from the second on it really moves. */
const [TREMBLES, MOVES] = [0.004, 0.012];

type Reading = { t: number; points: Point[] };

/**
 * Fits the body to the pictures. A picture is shown only once the model has read it and the next one, so every joint is
 * drawn where it was in that very picture, however fast somebody moves and however slow the phone is.
 */
export function createGlue() {
  const tracker = createTracker();
  let readings: Reading[] = [];
  let needs: number[] = [];
  let before: number | null = null;
  let behind = LEAST_BEHIND_MS;
  let shown = -Infinity;
  const sureAt: number[] = [];

  return {
    /** What the picture taken at `t` told, known at `arrived`. Null: nobody was found in it. */
    push(frame: Frame | null, t: number, arrived: number) {
      // Until now the reading before this one was the newest.
      if (before !== null) needs = [...needs, arrived - before].slice(-PACE_OF);
      before = t;
      const wanted = Math.min(MOST_BEHIND_MS, Math.max(LEAST_BEHIND_MS, ...needs));
      behind += (wanted - behind) * (needs.length < 4 ? 1 : EASE);
      if (!frame) return;
      const smooth = tracker.push(frame);
      const seen = tracker.seen() ?? frame;
      const points = seen.points.map((point, i) => {
        const calm = smooth.points[i];
        const off = Math.hypot(point.x - calm.x, point.y - calm.y);
        const share = Math.min(1, Math.max(0, (off - TREMBLES) / (MOVES - TREMBLES)));
        if (point.v >= SEEN) sureAt[i] = t;
        const v = point.v > 0 && t - (sureAt[i] ?? -Infinity) < JOINT_MS ? Math.max(point.v, SEEN) : point.v;
        return { ...point, x: calm.x + (point.x - calm.x) * share, y: calm.y + (point.y - calm.y) * share, v };
      });
      readings = [...readings.filter((one) => t - one.t < 2 * HOLD_MS), { t, points }];
    },
    /** Which moment is shown at `now`. It never runs backwards. */
    time(now: number): number {
      shown = Math.max(shown, now - behind);
      return shown;
    },
    /** The body as it was at that moment. */
    at(t: number): Point[] | null {
      const next = readings.findIndex((one) => one.t >= t);
      const a = next < 0 ? readings.at(-1) : readings[next - 1];
      const b = next < 0 ? undefined : readings[next];
      if (b && (b.t === t || !a)) return b.t - t <= LEAST_BEHIND_MS ? b.points : null;
      if (!a) return null;
      if (b && b.t - a.t <= HOLD_MS) {
        const share = (t - a.t) / (b.t - a.t);
        return a.points.map((p, i) => ({
          ...p, x: p.x + (b.points[i].x - p.x) * share, y: p.y + (b.points[i].y - p.y) * share, v: Math.max(p.v, b.points[i].v),
        }));
      }
      const age = t - a.t;
      if (age > HOLD_MS) return null;
      return age > FAINT_MS ? a.points.map((p) => ({ ...p, v: Math.min(p.v, FAINT) })) : a.points;
    },
    /** How long after it was taken a picture is shown. */
    behind: () => behind,
  };
}
