import type { PrimaryGoal } from "@/lib/validations/goals.schema";

export type WeightTrendTone = "good" | "warn" | "muted";

/**
 * Whether a weight change is good news depends on the goal: a drop is good
 * when losing weight, a gain is good when building muscle, and for losing fat
 * while building muscle (recomposition), staying fit or endurance the scale
 * alone says little, so it is shown neutral.
 */
export function weightTrendTone(change: number | null, goal: PrimaryGoal | null | undefined): WeightTrendTone {
  if (change == null || change === 0) return "muted";
  switch (goal ?? "lose_weight") {
    case "lose_weight":
      return change < 0 ? "good" : "warn";
    case "build_muscle":
      return change > 0 ? "good" : "warn";
    default:
      return "muted";
  }
}
