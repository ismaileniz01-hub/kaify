export type ConfirmationStatus = "pending" | "confirmed" | "rejected";

/** What the card saves; decides which numbers it shows and which edit form opens. */
export type ConfirmationKind = "meal" | "water" | "workout" | "other";

export type ChatConfirmationPayload = {
  pendingId: string;
  /** English fallback; the card renders its own localized line from the numbers. */
  summary: string;
  kind?: ConfirmationKind;
  status?: ConfirmationStatus;
  confidence?: number;
  calories?: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  waterLiters?: number;
  workoutsCompleted?: number;
  caloriesBurned?: number;
  createdAt?: string;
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
  /** One workout a day: adds none if today already has one when confirmed. */
  workoutOncePerDay?: boolean;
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

function positive(value: unknown): number | undefined {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

function nonNegative(value: unknown): number | undefined {
  if (value === null || value === undefined || value === "") return undefined;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

export function confirmationKindOf(card: {
  calories?: number;
  protein?: number;
  waterLiters?: number;
  workoutsCompleted?: number;
  caloriesBurned?: number;
}): ConfirmationKind {
  if (card.calories != null || card.protein != null) return "meal";
  if (card.workoutsCompleted != null || card.caloriesBurned != null) return "workout";
  if (card.waterLiters != null) return "water";
  return "other";
}

export function confirmationCardFromPending(
  pendingId: string,
  payload: PendingAnalyticsPayload,
  createdAt?: string,
  status?: ConfirmationStatus,
): ChatConfirmationPayload {
  const waterLiters = positive(
    payload.delta?.waterLiters ??
      payload.patch?.waterLiters ??
      payload.patch?.water_liters,
  );
  const workoutsCompleted = positive(
    payload.delta?.workoutsCompleted ??
      payload.patch?.workoutsCompleted ??
      payload.patch?.workouts_completed,
  );
  const caloriesBurned = positive(
    payload.delta?.caloriesBurned ??
      payload.patch?.caloriesBurned ??
      payload.patch?.calories_burned,
  );
  const card: ChatConfirmationPayload = {
    pendingId,
    summary: payload.summary,
    calories: payload.meal?.calories,
    protein: payload.meal?.protein,
    carbs: payload.meal?.carbs,
    fat: payload.meal?.fat,
    ...(waterLiters != null ? { waterLiters } : {}),
    ...(payload.meal
      ? {}
      : {
          ...(workoutsCompleted != null ? { workoutsCompleted } : {}),
          ...(caloriesBurned != null ? { caloriesBurned } : {}),
        }),
    ...(createdAt ? { createdAt } : {}),
    ...(status && status !== "pending" ? { status } : {}),
  };
  card.kind = confirmationKindOf(card);
  return card;
}

/**
 * Read a card stored on a chat message. Older rows kept only
 * {pendingId, summary, patch}; the numbers there seed the card so it never
 * opens with empty boxes.
 */
export function normalizeConfirmationCard(raw: unknown): ChatConfirmationPayload | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const pendingId = typeof r.pendingId === "string" ? r.pendingId : "";
  if (!pendingId) return null;
  const patch =
    r.patch && typeof r.patch === "object" && !Array.isArray(r.patch)
      ? (r.patch as Record<string, unknown>)
      : {};
  const calories = nonNegative(r.calories ?? patch.caloriesConsumed ?? patch.calories_consumed);
  const protein = nonNegative(r.protein ?? patch.proteinG ?? patch.protein_g);
  const carbs = nonNegative(r.carbs ?? patch.carbsG ?? patch.carbs_g);
  const fat = nonNegative(r.fat ?? patch.fatG ?? patch.fat_g);
  const waterLiters = positive(r.waterLiters ?? patch.waterLiters ?? patch.water_liters);
  const workoutsCompleted = positive(
    r.workoutsCompleted ?? patch.workoutsCompleted ?? patch.workouts_completed,
  );
  const caloriesBurned = positive(
    r.caloriesBurned ?? patch.caloriesBurned ?? patch.calories_burned,
  );
  const status =
    r.status === "pending" || r.status === "confirmed" || r.status === "rejected"
      ? r.status
      : undefined;
  const card: ChatConfirmationPayload = {
    pendingId,
    summary: typeof r.summary === "string" ? r.summary : "",
    ...(status ? { status } : {}),
    ...(typeof r.confidence === "number" ? { confidence: r.confidence } : {}),
    ...(calories != null ? { calories } : {}),
    ...(protein != null ? { protein } : {}),
    ...(carbs != null ? { carbs } : {}),
    ...(fat != null ? { fat } : {}),
    ...(waterLiters != null ? { waterLiters } : {}),
    ...(workoutsCompleted != null ? { workoutsCompleted } : {}),
    ...(caloriesBurned != null ? { caloriesBurned } : {}),
    ...(typeof r.createdAt === "string" ? { createdAt: r.createdAt } : {}),
  };
  const kind =
    r.kind === "meal" || r.kind === "water" || r.kind === "workout" || r.kind === "other"
      ? r.kind
      : confirmationKindOf(card);
  card.kind = kind;
  return card;
}

/** Edited numbers from the card's edit sheet, by kind. */
export type ConfirmationEdit =
  | { kind: "meal"; calories: number; protein?: number; carbs?: number; fat?: number }
  | { kind: "water"; waterLiters: number }
  | { kind: "workout"; workoutsCompleted?: number; caloriesBurned?: number };

/**
 * Apply an edit to a pending payload. Meal macros the user left blank keep the
 * estimate (they were stored as 0 before); water and workout edits replace
 * the amounts the card will add.
 */
export function applyConfirmationEdit(
  current: PendingAnalyticsPayload,
  edit: ConfirmationEdit,
): PendingAnalyticsPayload {
  if (edit.kind === "meal") {
    const base = current.meal ?? { calories: 0, protein: 0, carbs: 0, fat: 0 };
    return mergeCorrectedAnalyticsPayload(current, {
      calories: edit.calories,
      protein: edit.protein ?? base.protein,
      carbs: edit.carbs ?? base.carbs,
      fat: edit.fat ?? base.fat,
    });
  }
  const delta: AnalyticsDelta = { ...(current.delta ?? {}) };
  const patch = { ...(current.patch ?? {}) };
  if (edit.kind === "water") {
    delta.waterLiters = edit.waterLiters;
    delete patch.waterLiters;
    delete patch.water_liters;
  } else {
    // Only the number the user changed moves; the other stays as it was.
    if (edit.workoutsCompleted != null) {
      delta.workoutsCompleted = edit.workoutsCompleted;
      delete patch.workoutsCompleted;
      delete patch.workouts_completed;
    }
    if (edit.caloriesBurned != null) {
      delta.caloriesBurned = edit.caloriesBurned;
      delete patch.caloriesBurned;
      delete patch.calories_burned;
    }
  }
  return {
    ...current,
    delta: sanitizeAnalyticsDelta(delta),
    patch: Object.keys(patch).length > 0 ? patch : undefined,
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

/** The pendingId of a chat message's confirmation card, if it carries one. */
export function cardPendingIdOf(payload: unknown): string | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const card = (payload as { confirmation?: unknown }).confirmation;
  if (!card || typeof card !== "object") return null;
  const id = (card as { pendingId?: unknown }).pendingId;
  return typeof id === "string" && id.length > 0 ? id : null;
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
