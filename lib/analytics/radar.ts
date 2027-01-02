/** Geometry of the body-score radar, shared by the site and Leo's chat card. */
export type RadarFrame = { cx: number; cy: number; radius: number };

export const RADAR_RINGS = [25, 50, 75, 100] as const;

/** Where a value from 0 to 100 sits on spoke `index` of `count`; the first spoke points up. */
export function radarPoint(frame: RadarFrame, index: number, count: number, value: number) {
  const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
  const r = (value / 100) * frame.radius;
  return { x: +(frame.cx + Math.cos(angle) * r).toFixed(2), y: +(frame.cy + Math.sin(angle) * r).toFixed(2) };
}

/** The outline through all values, as SVG polygon points. */
export function radarShape(frame: RadarFrame, values: readonly number[]): string {
  return values
    .map((value, i) => radarPoint(frame, i, values.length, value))
    .map(({ x, y }) => `${x},${y}`)
    .join(" ");
}
