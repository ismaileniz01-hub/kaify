import { getKaiLevel, getKaiLevelInfo } from "@/lib/kai-level";

export type ShareStyle = "poster" | "kai" | "sticker";

export type TrailPoint = { x: number; y: number };

export type CardTrail = {
  path: string;
  /** Path length in user units, for the dash that lights the run. */
  length: number;
  /** Length of the lit run, measured along the curve up to `here`. */
  lit: number;
  /** 0–1: how far along the road to the next Kai level the streak is. */
  progress: number;
  start: TrailPoint;
  end: TrailPoint;
  here: TrailPoint;
  ticks: (TrailPoint & { lit: boolean })[];
  fromLevel: number;
  toLevel: number | null;
};

const W = 312;
const SAMPLES = 64;
const TICKS = 9;

/** A winding climb across the card, bottom left to top right. */
function trailAt(t: number): TrailPoint {
  const x = 10 + t * (W - 20);
  const y = 92 - t * 66 + Math.sin(t * Math.PI * 2.4) * 14;
  return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
}

/** Where the streak stands between the current Kai level and the next. */
export function trailProgress(streak: number): number {
  const s = Math.max(0, Math.floor(streak));
  const info = getKaiLevelInfo(s);
  if (info.nextLevelAt === null) return 1;
  const from = [0, 0, 31, 61, 120][info.level];
  return Math.min(1, Math.max(0, (s - from) / (info.nextLevelAt - from)));
}

/**
 * The share card's road: a polyline sampled evenly in t. The lit run is a
 * dash measured along the same curve, so it ends exactly at the marker.
 */
export function cardTrail(streak: number): CardTrail {
  const pts = Array.from({ length: SAMPLES + 1 }, (_, i) => trailAt(i / SAMPLES));
  const path = pts.map((p, i) => `${i ? "L" : "M"}${p.x} ${p.y}`).join(" ");
  let length = 0;
  for (let i = 1; i < pts.length; i++) {
    length += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  }
  const progress = trailProgress(streak);
  let lit = 0;
  for (let i = 1; i <= SAMPLES; i++) {
    const a = trailAt(((i - 1) / SAMPLES) * progress);
    const b = trailAt((i / SAMPLES) * progress);
    lit += Math.hypot(b.x - a.x, b.y - a.y);
  }
  const level = getKaiLevel(Math.max(0, streak));
  return {
    path,
    length: Math.round(length * 10) / 10,
    lit: Math.round(lit * 10) / 10,
    progress,
    start: pts[0],
    end: pts[SAMPLES],
    here: trailAt(progress),
    ticks: Array.from({ length: TICKS }, (_, i) => {
      const t = (i + 1) / (TICKS + 1);
      return { ...trailAt(t), lit: t <= progress };
    }),
    fromLevel: level,
    toLevel: level < 4 ? level + 1 : null,
  };
}

/** Big number size: the digits always fit the card's 312 px column. */
export function numberSize(streak: number, style: ShareStyle): number {
  const digits = String(Math.max(0, Math.floor(streak))).length;
  const base = style === "kai" ? 132 : 176;
  if (digits <= 2) return base;
  if (digits === 3) return Math.round(base * 0.74);
  return Math.round(base * 0.58);
}
