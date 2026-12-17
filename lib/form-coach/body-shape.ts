import type { Frame, Point } from "./frame";

const JOINTS = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
const SURE = 0.5;
/** The joints that moved most tell whether the body is back. */
const MOST = 4;

export type Shape = Array<Point | null>;

/** The places of the main joints in one picture. */
export const shapeOf = (frame: Frame): Shape => JOINTS.map((i) => (frame.points[i].v >= SURE ? frame.points[i] : null));

const gap = (a: Point | null, b: Point | null) => (a && b ? Math.hypot(a.x - b.x, a.y - b.y) : null);

/** How far the body went from `start` to `turn`, and how far from `start` it still is at `end`. Same joints, picture heights. */
export function wentAndLeft(start: Shape, turn: Shape, end: Shape): { went: number; left: number } | null {
  const moves = start.flatMap((point, i) => {
    const [went, left] = [gap(point, turn[i]), gap(point, end[i])];
    return went === null || left === null ? [] : [{ went, left }];
  });
  if (moves.length < MOST) return null;
  const main = moves.sort((a, b) => b.went - a.went).slice(0, MOST);
  const sum = (key: "went" | "left") => main.reduce((all, move) => all + move[key], 0) / MOST;
  return { went: sum("went"), left: sum("left") };
}
