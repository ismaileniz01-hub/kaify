import type { ContactId } from "@/lib/contacts";
import type { HomeDTO } from "@/lib/services/home.service";
import { LB_PER_KG } from "@/lib/units";


/** The one figure each coach keeps in the chat header. */
export type CoachHeaderStat =
  | { kind: "calories"; percent: number }
  | { kind: "workouts"; done: number; target: number }
  | { kind: "weight"; value: number; unit: "kg" | "lb" }
  | { kind: "streak"; days: number };

export function coachHeaderStat(
  coachId: ContactId,
  data: { home: HomeDTO | null; weightKg: number | null; imperial: boolean },
): CoachHeaderStat | null {
  const { home, weightKg, imperial } = data;
  switch (coachId) {
    case "maya": {
      const percent = home?.stats.goalPercent;
      return percent == null ? null : { kind: "calories", percent: Math.max(0, Math.round(percent)) };
    }
    case "alex": {
      if (!home || home.goals.workoutsTarget <= 0) return null;
      return { kind: "workouts", done: home.weeklyReview.workouts, target: home.goals.workoutsTarget };
    }
    case "leo": {
      if (weightKg == null || !Number.isFinite(weightKg) || weightKg <= 0) return null;
      const value = imperial ? weightKg * LB_PER_KG : weightKg;
      return { kind: "weight", value: Math.round(value * 10) / 10, unit: imperial ? "lb" : "kg" };
    }
    case "kai": {
      const days = home?.stats.streak ?? 0;
      return days > 0 ? { kind: "streak", days } : null;
    }
    default:
      return null;
  }
}
