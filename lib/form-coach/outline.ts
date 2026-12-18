/** Places between the hip (0) and the shoulder (1) where the width of the body is measured. */
export const OUTLINE_AT = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9] as const;

/**
 * Distance from the hip-shoulder line to the edge of the body, in torso lengths.
 * `left` looks to the left when the shoulder is above the hip. Null: the line is outside the body there.
 */
export type Outline = { left: Array<number | null>; right: Array<number | null> };

export type BodyMask = { data: ArrayLike<number>; width: number; height: number; /** Values from here on are body. */ from: number };

type Spot = { x: number; y: number };

/** Nothing of a torso is further from its middle line than this. */
const FARTHEST = 0.6;

/**
 * The pose model has no points on the spine. The edge of the body seen from the
 * side shows what it cannot: whether the back is flat, rounded or hollow.
 * Places are 0-1 from the top left, `aspect` is picture width / height.
 */
export function readOutline(mask: BodyMask, hip: Spot, shoulder: Spot, aspect: number): Outline | null {
  const [dx, dy] = [(shoulder.x - hip.x) * aspect, shoulder.y - hip.y];
  const torso = Math.hypot(dx, dy);
  if (torso < 0.05) return null;
  const isBody = (x: number, y: number) => {
    const [column, row] = [Math.floor((x / aspect) * mask.width), Math.floor(y * mask.height)];
    if (column < 0 || row < 0 || column >= mask.width || row >= mask.height) return false;
    return mask.data[row * mask.width + column] >= mask.from;
  };
  const step = 0.5 / mask.height;
  const edge = (at: number, side: 1 | -1): number | null => {
    const [x, y] = [hip.x * aspect + dx * at, hip.y + dy * at];
    if (!isBody(x, y)) return null;
    // Up the body is (dx, dy); a quarter turn from it points to its left.
    const [nx, ny] = [(dy / torso) * side, (-dx / torso) * side];
    let gone = 0;
    while (gone < FARTHEST * torso && isBody(x + nx * gone, y + ny * gone)) gone += step;
    return gone / torso;
  };
  return { left: OUTLINE_AT.map((at) => edge(at, 1)), right: OUTLINE_AT.map((at) => edge(at, -1)) };
}
