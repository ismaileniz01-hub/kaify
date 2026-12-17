import type { Line } from "./body-lines";
import type { Point } from "./frame";
import type { IssueId } from "./types";

/** One recorded rep as a moving drawing: places of the joints, never a picture. Lives only as long as the result is open. */
export type Take = {
  /** The mistake it shows. Null: the cleanest rep of the set. */
  issue: IssueId | null;
  lines: Line[];
  /** Milliseconds since the beginning, and x, y (up) and confidence of every point. */
  frames: Array<{ t: number; points: Array<readonly [number, number, number]> }>;
};

/** 15 pictures per second look smooth and keep a minute of training small. */
const EVERY_MS = 60;
const KEPT_MS = 12_000;
const AROUND_MS = 200;
const LONGEST_MS = 8_000;

/** Remembers the last seconds, and from them the reps worth looking at again. */
export function createTakes() {
  let recent: Take["frames"] = [];
  const kept = new Map<IssueId | null, Take>();
  return {
    push(points: Point[], t: number) {
      if (t - (recent.at(-1)?.t ?? -Infinity) < EVERY_MS) return;
      recent = [...recent.filter((frame) => t - frame.t < KEPT_MS), { t, points: points.map(({ x, y, v }) => [x, y, v] as const) }];
    },
    /** A rep or a second is over. `wrong` are its mistakes with the parts that show them. */
    keep(from: number, to: number, wrong: ReadonlyArray<{ id: IssueId; lines: Line[] }>) {
      const begin = Math.max(from - AROUND_MS, to - LONGEST_MS);
      const frames = recent.filter(({ t }) => t >= begin && t <= to + AROUND_MS).map(({ t, points }) => ({ t: t - begin, points }));
      if (frames.length < 6) return;
      // A later rep shows the same mistake after it was pointed out, so it replaces the earlier one.
      for (const { id, lines } of wrong) kept.set(id, { issue: id, lines, frames });
      if (wrong.length === 0) kept.set(null, { issue: null, lines: [], frames });
    },
    all: () => [...kept.values()],
  };
}
