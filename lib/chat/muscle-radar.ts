import type { MuscleGroup } from "@/lib/validations/analysis.schema";

/** Around the radar the way the body reads: upper body on top, legs at the bottom. */
export const RADAR_ORDER: readonly MuscleGroup[] = [
  "shoulders",
  "chests",
  "biceps",
  "core",
  "upper_legs",
  "calves",
  "triceps",
  "back",
];

/** Fewer spokes than this do not make a shape. */
export const MIN_RADAR_MUSCLES = 3;
const MAX_CHANGES = 3;

export type RadarMuscle = { muscle: MuscleGroup; score: number; change: number | null };

export type MuscleRadar = {
  muscles: RadarMuscle[];
  /** The scan before, only when it scored every muscle of this one. */
  before: number[] | null;
  /** The biggest moves since the last scan, up or down. */
  changes: RadarMuscle[];
  /** The muscle that gained most, if any did. */
  best: MuscleGroup | null;
};

const isScore = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/**
 * Leo only scores the muscles a photo shows, so the radar has a spoke for each
 * of those and none for the rest. Null means: too few, draw bars instead.
 */
export function buildMuscleRadar(
  scores: Partial<Record<string, number>>,
  previous: Partial<Record<string, number>> | null,
): MuscleRadar | null {
  const seen = RADAR_ORDER.filter((muscle) => isScore(scores[muscle]));
  if (seen.length < MIN_RADAR_MUSCLES) return null;
  const muscles = seen.map((muscle) => {
    const score = Math.round(scores[muscle]!);
    const last = previous?.[muscle];
    return { muscle, score, change: isScore(last) ? score - Math.round(last) : null };
  });
  const moved = muscles.filter((m) => m.change).sort((a, b) => Math.abs(b.change!) - Math.abs(a.change!));
  const gained = moved.filter((m) => m.change! > 0);
  return {
    muscles,
    before: muscles.every((m) => m.change !== null) ? muscles.map((m) => m.score - m.change!) : null,
    changes: moved.slice(0, MAX_CHANGES),
    best: gained[0]?.muscle ?? null,
  };
}
