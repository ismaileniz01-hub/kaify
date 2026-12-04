export type ConfirmationStatus = "pending" | "confirmed" | "rejected";

export type ChatConfirmationPayload = {
  pendingId: string;
  summary: string;
  status?: ConfirmationStatus;
  confidence?: number;
  calories?: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  waterLiters?: number;
};

/**
 * K-024: amounts to ADD on confirm. A stored absolute total lost water when two
 * cards were open (0.3 + 0.5 -> 0.5) and wrote yesterday's total onto today.
 */
export type AnalyticsDelta = {
  waterLiters?: number;
  workoutsCompleted?: number;
  caloriesBurned?: number;
};

export type PendingAnalyticsPayload = {
  summary: string;
  patch?: Record<string, number>;
  delta?: AnalyticsDelta;
  meal?: { calories: number; protein: number; carbs: number; fat: number };
};

/** Clamp a delta to sane per-card amounts; drops anything non-positive. */
export function sanitizeAnalyticsDelta(delta: unknown): AnalyticsDelta | undefined {
  if (!delta || typeof delta !== "object") return undefined;
  const d = delta as Record<string, unknown>;
  const out: AnalyticsDelta = {};
  const pick = (v: unknown, max: number, digits: number) => {
    const n = typeof v === "number" ? v : Number(v);
    if (!Number.isFinite(n) || n <= 0) return undefined;
    const f = 10 ** digits;
    return Math.min(max, Math.round(n * f) / f);
  };
  const water = pick(d.waterLiters, 10, 2);
  const workouts = pick(d.workoutsCompleted, 5, 0);
  const burned = pick(d.caloriesBurned, 5000, 0);
  if (water != null) out.waterLiters = water;
  if (workouts != null) out.workoutsCompleted = workouts;
  if (burned != null) out.caloriesBurned = burned;
  return Object.keys(out).length > 0 ? out : undefined;
}

/** Keep water/workout extras when the user edits macros on the confirm card. */
export function mergeCorrectedAnalyticsPayload(
  current: PendingAnalyticsPayload,
  meal: { calories: number; protein: number; carbs: number; fat: number },
): PendingAnalyticsPayload {
  const patch = { ...(current.patch ?? {}) };
  delete patch.caloriesConsumed;
  delete patch.calories_consumed;
  delete patch.proteinG;
  delete patch.protein_g;
  delete patch.carbsG;
  delete patch.carbs_g;
  delete patch.fatG;
  delete patch.fat_g;
  return {
    ...current,
    meal,
    patch: Object.keys(patch).length > 0 ? patch : undefined,
  };
}

export function confirmationCardFromPending(
  pendingId: string,
  payload: PendingAnalyticsPayload,
): ChatConfirmationPayload {
  const waterLiters = Number(
    payload.delta?.waterLiters ??
      payload.patch?.waterLiters ??
      payload.patch?.water_liters,
  );
  return {
    pendingId,
    summary: payload.summary,
    calories: payload.meal?.calories,
    protein: payload.meal?.protein,
    carbs: payload.meal?.carbs,
    fat: payload.meal?.fat,
    ...(Number.isFinite(waterLiters) && waterLiters > 0
      ? { waterLiters }
      : {}),
  };
}

export function resolvedConfirmationStatus(
  confirmation: { status?: string } | null | undefined,
): "confirmed" | "rejected" | null {
  if (confirmation?.status === "confirmed" || confirmation?.status === "rejected") {
    return confirmation.status;
  }
  return null;
}

export function mergeConfirmationStamp(
  payload: unknown,
  status: "confirmed" | "rejected",
): Record<string, unknown> {
  const base =
    payload && typeof payload === "object" && !Array.isArray(payload)
      ? { ...(payload as Record<string, unknown>) }
      : {};
  const existing =
    base.confirmation &&
    typeof base.confirmation === "object" &&
    !Array.isArray(base.confirmation)
      ? { ...(base.confirmation as Record<string, unknown>) }
      : {};
  return {
    ...base,
    saved: status === "confirmed",
    confirmation: {
      ...existing,
      status,
    },
  };
}
