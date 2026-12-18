import { ApiError } from "@/lib/api/errors";
import type { ConfirmationEdit } from "@/lib/analytics/confirmation-payload";

function optionalNumber(value: unknown): number | undefined {
  if (value === null || value === undefined || value === "") return undefined;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

/** Edited numbers by card kind; blank macros keep the estimate. */
export function parseConfirmationEdit(raw: Record<string, unknown> | null): ConfirmationEdit {
  const kind = raw?.kind;
  if (kind === "water") {
    const waterLiters = optionalNumber(raw?.waterLiters);
    if (waterLiters == null || waterLiters <= 0) {
      throw new ApiError("VALIDATION_ERROR", "waterLiters must be a positive number.");
    }
    return { kind: "water", waterLiters };
  }
  if (kind === "workout") {
    const workoutsCompleted = optionalNumber(raw?.workoutsCompleted);
    const caloriesBurned = optionalNumber(raw?.caloriesBurned);
    if (workoutsCompleted == null && caloriesBurned == null) {
      throw new ApiError("VALIDATION_ERROR", "Nothing to change on this workout.");
    }
    return { kind: "workout", workoutsCompleted, caloriesBurned };
  }
  const calories = optionalNumber(raw?.calories);
  if (calories == null || calories <= 0) {
    throw new ApiError("VALIDATION_ERROR", "calories must be a positive number.");
  }
  return {
    kind: "meal",
    calories,
    protein: optionalNumber(raw?.protein),
    carbs: optionalNumber(raw?.carbs),
    fat: optionalNumber(raw?.fat),
  };
}
