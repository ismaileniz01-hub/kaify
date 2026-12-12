export type ShareStyle = "poster" | "kai" | "sticker";

export type TrailPoint = { x: number; y: number };

export type CardTrail = {
  path: string;
  /** Path length in user units, for the dash that lights the run. */
  length: number;
  /** Length of the lit run, measured along the curve up to `here`. */
  lit: number;
  /** 0–1: how much of today's goal is done. */
  progress: number;
  start: TrailPoint;
  end: TrailPoint;
  here: TrailPoint;
  ticks: (TrailPoint & { lit: boolean })[];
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

/** Today's goal percent (the home ring's centre) as 0–1; unknown counts as 0. */
export function goalProgress(goalPercent: number | null | undefined): number {
  if (goalPercent == null || !Number.isFinite(goalPercent)) return 0;
  return Math.min(1, Math.max(0, goalPercent / 100));
}

/**
 * The share card's road: a polyline sampled evenly in t. The lit run is a
 * dash measured along the same curve, so it ends exactly at the marker.
 */
export function cardTrail(progress: number): CardTrail {
  const p = Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 0));
  const pts = Array.from({ length: SAMPLES + 1 }, (_, i) => trailAt(i / SAMPLES));
  const path = pts.map((q, i) => `${i ? "L" : "M"}${q.x} ${q.y}`).join(" ");
  let length = 0;
  for (let i = 1; i < pts.length; i++) {
    length += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  }
  let lit = 0;
  for (let i = 1; i <= SAMPLES; i++) {
    const a = trailAt(((i - 1) / SAMPLES) * p);
    const b = trailAt((i / SAMPLES) * p);
    lit += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return {
    path,
    length: Math.round(length * 10) / 10,
    lit: Math.round(lit * 10) / 10,
    progress: p,
    start: pts[0],
    end: pts[SAMPLES],
    here: trailAt(p),
    ticks: Array.from({ length: TICKS }, (_, i) => {
      const t = (i + 1) / (TICKS + 1);
      return { ...trailAt(t), lit: t <= p };
    }),
  };
}

/** Today's workout against a daily target of one: "1/1" or "0/1". */
export function dailyWorkout(workoutsToday: number | null | undefined): string {
  if (workoutsToday == null || !Number.isFinite(workoutsToday)) return "–/1";
  return `${Math.min(1, Math.max(0, Math.floor(workoutsToday)))}/1`;
}

/** Big number size: the digits always fit the card's 312 px column. */
export function numberSize(streak: number, style: ShareStyle): number {
  const digits = String(Math.max(0, Math.floor(streak))).length;
  const base = style === "kai" ? 132 : 176;
  if (digits <= 2) return base;
  if (digits === 3) return Math.round(base * 0.74);
  return Math.round(base * 0.58);
}
