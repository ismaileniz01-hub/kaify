import type { AnalyticsBundleDTO } from "@/lib/services/analytics.service";

const average = (values: number[]) =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;

/** The last seven days in one line, so the team talks about the week and not only about today. */
export function lastSevenDaysFacts(bundle: Pick<AnalyticsBundleDTO, "monthHistory" | "weightTrendKg">): string {
  const days = (bundle.monthHistory ?? []).slice(-7);
  if (days.length === 0) return "";
  const eaten = days.filter((day) => day.foodLogged);
  const watered = days.filter((day) => day.waterLiters > 0);
  const parts = [
    `workouts ${days.reduce((sum, day) => sum + day.workoutsCompleted, 0)}`,
    `food logged ${eaten.length} of ${days.length} days`,
  ];
  if (eaten.length) {
    parts.push(
      `average ${Math.round(average(eaten.map((day) => day.caloriesConsumed)))} kcal (goal ${Math.round(
        average(eaten.map((day) => day.calorieGoal)),
      )})`,
      `average protein ${Math.round(average(eaten.map((day) => day.proteinG)))} g`,
    );
  }
  if (watered.length) parts.push(`average water ${average(watered.map((day) => day.waterLiters)).toFixed(1)} L`);
  if (bundle.weightTrendKg) {
    parts.push(`weight ${bundle.weightTrendKg > 0 ? "+" : ""}${bundle.weightTrendKg.toFixed(1)} kg since the last weigh-in`);
  }
  return `last_7_days: ${parts.join(", ")}`;
}
