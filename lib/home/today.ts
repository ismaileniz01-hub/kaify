import type { AnalyticsDailyDTO } from "@/lib/services/analytics.service";

/** Today's intake against goals, as the home rings show it. */
export type HomeTodayDTO = {
  calories: number;
  calorieGoal: number;
  proteinG: number;
  proteinGoalG: number;
  /** Carbs and fat too, so home's ring is whole on first paint (optional: older cached homes lack them). */
  carbsG?: number;
  carbsGoalG?: number;
  fatG?: number;
  fatGoalG?: number;
  waterLiters: number;
  waterGoalLiters: number;
  workouts: number;
  workoutsTarget: number;
};

export function homeToday(row: AnalyticsDailyDTO | null): HomeTodayDTO | null {
  if (!row) return null;
  return {
    calories: row.caloriesConsumed,
    calorieGoal: row.calorieGoal,
    proteinG: row.proteinG,
    proteinGoalG: row.proteinGoalG,
    carbsG: row.carbsG,
    carbsGoalG: row.carbsGoalG,
    fatG: row.fatG,
    fatGoalG: row.fatGoalG,
    waterLiters: row.waterLiters,
    waterGoalLiters: row.waterGoalLiters,
    workouts: row.workoutsCompleted,
    workoutsTarget: row.workoutsTarget,
  };
}
