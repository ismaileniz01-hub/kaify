/**
 * Client helpers for the "add to analytics" card (Maya meals and water,
 * Alex workouts): a stable retry key, a localized summary line and a clear
 * reason when saving fails.
 */

import type {
  ChatConfirmationPayload,
  ConfirmationEdit,
  ConfirmationKind,
} from "@/lib/analytics/confirmation-payload";

type Translate = (key: string, params?: Record<string, string | number>) => string;
type FormatNumber = (value: number, maximumFractionDigits?: number) => string;

export type ConfirmAction = "confirm" | "reject" | "correct";

function shortHash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i += 1) {
    h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  }
  return h.toString(36);
}

/**
 * Same card, same answer, same numbers → same key. A retry after a timeout is
 * then replayed by the server instead of failing or saving twice.
 */
export function confirmationIdempotencyKey(
  pendingId: string,
  action: ConfirmAction,
  edit?: ConfirmationEdit | null,
): string {
  const id = pendingId.replace(/[^A-Za-z0-9-]/g, "").slice(0, 64);
  const suffix = edit ? `-${shortHash(JSON.stringify(edit))}` : "";
  return `ac-${id}-${action}${suffix}`;
}

export function confirmationKind(card: ChatConfirmationPayload): ConfirmationKind {
  return card.kind ?? "other";
}

/** One line in the user's language, built from the card's numbers. */
export function confirmationSummaryLine(
  card: ChatConfirmationPayload,
  t: Translate,
  fmt: FormatNumber,
): string {
  const kind = confirmationKind(card);
  const water =
    card.waterLiters != null && card.waterLiters > 0
      ? t("analytics.confirm.summary_water", { liters: fmt(card.waterLiters, 2) })
      : "";
  if (kind === "meal" && card.calories != null) {
    const meal = t("analytics.confirm.summary_meal", {
      calories: fmt(Math.round(card.calories)),
      protein: fmt(Math.round(card.protein ?? 0)),
      carbs: fmt(Math.round(card.carbs ?? 0)),
      fat: fmt(Math.round(card.fat ?? 0)),
    });
    return water ? `${meal} + ${water}` : meal;
  }
  if (kind === "workout") {
    const count = Math.max(1, Math.round(card.workoutsCompleted ?? 1));
    const head =
      count === 1
        ? t("analytics.confirm.summary_workout_one")
        : t("analytics.confirm.summary_workout_many", { count: fmt(count) });
    return card.caloriesBurned != null && card.caloriesBurned > 0
      ? `${head} · ${t("analytics.confirm.summary_burned", {
          kcal: fmt(Math.round(card.caloriesBurned)),
        })}`
      : head;
  }
  if (kind === "water" && water) return water;
  return card.summary;
}

function errorCode(error: unknown): string {
  if (typeof error !== "object" || error === null || !("code" in error)) return "";
  return String((error as { code?: unknown }).code);
}

function errorReason(error: unknown): string {
  if (typeof error !== "object" || error === null || !("details" in error)) return "";
  const details = (error as { details?: unknown }).details;
  if (!details || typeof details !== "object" || Array.isArray(details)) return "";
  const reason = (details as { reason?: unknown }).reason;
  return typeof reason === "string" ? reason : "";
}

/** Worth one quiet retry with the same key: no answer, or still running. */
export function isRetryableConfirmError(error: unknown): boolean {
  const code = errorCode(error);
  if (code === "NETWORK" || code === "SERVICE_UNAVAILABLE") return true;
  return code === "CONFLICT" && errorReason(error) === "";
}

/** The i18n key that says why the card could not be saved. */
export function confirmationErrorKey(error: unknown): string {
  const code = errorCode(error);
  const reason = errorReason(error);
  if (reason === "expired") return "analytics.confirm.err_expired";
  if (reason === "rejected") return "analytics.confirm.err_skipped";
  if (reason === "missing") return "analytics.confirm.err_missing";
  if (code === "FORBIDDEN") return "analytics.confirm.err_consent";
  if (code === "VALIDATION_ERROR") return "analytics.confirm.err_invalid";
  if (code === "NETWORK" || code === "SERVICE_UNAVAILABLE" || code === "CONFLICT") {
    return "analytics.confirm.err_network";
  }
  return "analytics.confirm.failed";
}

/** A dead card: retrying can never work, so the card hides its buttons. */
export function isFinalConfirmError(error: unknown): boolean {
  const reason = errorReason(error);
  return reason === "expired" || reason === "rejected" || reason === "missing";
}
