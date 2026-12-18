import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError } from "@/lib/api/errors";
import { writeConfirmAnalyticsPending } from "@/lib/repositories/analytics-write.repository";
import { readTodayWorkoutCount } from "@/lib/services/analytics.service";
import { invalidateHomeBundleCache, invalidateUserReadCaches } from "@/lib/cache/invalidate";
import { sanitizeAnalyticsPatch, sanitizeMealMacros } from "@/lib/analytics/bounds";
import { emitKaiosEventBestEffort } from "@/lib/kaios/events";
import {
  applyConfirmationEdit,
  confirmationCardFromPending,
  mergeConfirmationStamp,
  sanitizeAnalyticsDelta,
  type ChatConfirmationPayload,
  type ConfirmationEdit,
  type PendingAnalyticsPayload,
} from "@/lib/analytics/confirmation-payload";
import { emitProductEvent, emitFirstActivation, productEventIdempotencyKey } from "@/lib/events/product";
import { logger } from "@/lib/logger";
import type { Json } from "@/lib/types/database.types";

/** Pending meal/analytics confirmations expire after 24h (application-enforced). */
export const PENDING_ANALYTICS_TTL_MS = 24 * 60 * 60 * 1000;

export function pendingAnalyticsIsExpired(
  createdAt: string,
  now = Date.now(),
): boolean {
  const t = Date.parse(createdAt);
  if (!Number.isFinite(t)) return true;
  return now - t > PENDING_ANALYTICS_TTL_MS;
}

export type { PendingAnalyticsPayload };

/** The same meal or workout offered again this soon is the same one. */
const DUPLICATE_CARD_WINDOW_MS = 30 * 60 * 1000;

/**
 * What makes two cards the same thing. Water has none: every glass counts,
 * so two "I drank a glass" cards are two glasses.
 */
export function analyticsCardFingerprint(payload: PendingAnalyticsPayload): string | null {
  if (payload.meal) {
    const m = payload.meal;
    return `meal:${Math.round(m.calories)}:${Math.round(m.protein)}:${Math.round(m.carbs)}:${Math.round(m.fat)}`;
  }
  const workouts = payload.delta?.workoutsCompleted;
  const burned = payload.delta?.caloriesBurned;
  if (workouts || burned) return `workout:${workouts ?? 0}:${burned ?? 0}`;
  return null;
}

export type PendingAnalyticsCard = {
  pendingId: string;
  /** confirmed: this was already saved, so the card must not ask again. */
  status: "pending" | "confirmed";
  reused: boolean;
};

type CardParams = {
  userId: string;
  coachId: string;
  source: "chat" | "photo";
  payload: PendingAnalyticsPayload;
  messageId?: string | null;
  sourceMessageId?: string | null;
};

/**
 * An open or saved card for the same photo, or the same meal or workout from
 * the last half hour. Best effort: on any read error a new card is made.
 */
async function findDuplicateCard(
  admin: SupabaseClient,
  params: CardParams,
  payload: PendingAnalyticsPayload,
): Promise<PendingAnalyticsCard | null> {
  const fingerprint = analyticsCardFingerprint(payload);
  if (!params.sourceMessageId && !fingerprint) return null;
  try {
    let query = admin
      .from("analytics_pending_confirmations")
      .select("id, status, payload, created_at, source_message_id")
      .eq("user_id", params.userId)
      .eq("coach_id", params.coachId)
      .in("status", ["pending", "applying", "confirmed"]);
    query = params.sourceMessageId
      ? query.eq("source_message_id", params.sourceMessageId)
      : query.gte("created_at", new Date(Date.now() - DUPLICATE_CARD_WINDOW_MS).toISOString());
    const { data, error } = await query.order("created_at", { ascending: false }).limit(10);
    if (error || !Array.isArray(data)) return null;
    const now = Date.now();
    for (const row of data) {
      if (!row?.id) continue;
      const open = row.status === "pending" || row.status === "applying";
      if (open && pendingAnalyticsIsExpired(String(row.created_at), now)) continue;
      const samePhoto = Boolean(params.sourceMessageId);
      const rowPayload =
        row.payload && typeof row.payload === "object"
          ? (row.payload as PendingAnalyticsPayload)
          : null;
      const sameThing =
        fingerprint != null && rowPayload != null && analyticsCardFingerprint(rowPayload) === fingerprint;
      if (!samePhoto && !sameThing) continue;
      return {
        pendingId: String(row.id),
        status: row.status === "confirmed" ? "confirmed" : "pending",
        reused: true,
      };
    }
  } catch (error) {
    logger.warn("[analytics-confirmation] duplicate card check failed", {
      error: error instanceof Error ? error.message : "unknown",
    });
  }
  return null;
}

/**
 * Open a yes/no card, unless the same thing already has one: then reuse it,
 * so it is never saved twice and a saved one never asks again.
 */
export async function createPendingAnalyticsCard(params: CardParams): Promise<PendingAnalyticsCard> {
  const admin = createAdminSupabaseClient() as SupabaseClient;
  const payload: PendingAnalyticsPayload = {
    summary: params.payload.summary,
    patch: params.payload.patch
      ? (sanitizeAnalyticsPatch(params.payload.patch) as Record<string, number>)
      : undefined,
    delta: sanitizeAnalyticsDelta(params.payload.delta),
    meal: params.payload.meal
      ? sanitizeMealMacros(params.payload.meal)
      : undefined,
    ...(params.payload.workoutOncePerDay === true ? { workoutOncePerDay: true } : {}),
  };
  const duplicate = await findDuplicateCard(admin, params, payload);
  if (duplicate) return duplicate;
  const pendingId = await insertPendingCard(admin, params, payload);
  return { pendingId, status: "pending", reused: false };
}

export async function createPendingAnalyticsConfirmation(params: CardParams): Promise<string> {
  return (await createPendingAnalyticsCard(params)).pendingId;
}

async function insertPendingCard(
  admin: SupabaseClient,
  params: CardParams,
  payload: PendingAnalyticsPayload,
): Promise<string> {
  const { data, error } = await admin
    .from("analytics_pending_confirmations")
    .insert({
      user_id: params.userId,
      coach_id: params.coachId,
      source: params.source,
      payload: payload as unknown as Json,
      message_id: params.messageId ?? null,
      source_message_id: params.sourceMessageId ?? null,
      status: "pending",
    })
    .select("id")
    .single();

  if (error || !data) {
    throw new ApiError("INTERNAL_ERROR", "Could not create the consent record.");
  }
  emitProductEvent({
    name: "scan.result_shown",
    userId: params.userId,
    properties: {
      scan_type: payload.meal ? "meal" : "analytics",
      confidence_bucket: "pending",
      model: params.source,
    },
    idempotencyKey: productEventIdempotencyKey([
      "scan.result_shown",
      params.userId,
      data.id,
    ]),
  });
  return data.id;
}

/** A chat "yes" this soon after the coach's card was answered is about that card. */
const RECENT_ANSWER_MS = 10 * 60 * 1000;

export type ChatAnswerOutcome =
  | { outcome: "confirmed"; pendingId: string; payload: PendingAnalyticsPayload | null }
  | { outcome: "rejected"; pendingId: string }
  | { outcome: "already"; pendingId: string; status: "confirmed" | "rejected" | "applying" }
  | { outcome: "none" };

/**
 * Answer the newest analytics card of the coach the user is talking to
 * (a typed "evet" / "hayır", in any language). K-023: never another coach's
 * card. When that card was already answered a moment ago (button tapped,
 * then "evet" typed), report it as handled so nothing is saved twice and no
 * new card asks again.
 */
export async function answerLatestPendingAnalytics(
  userId: string,
  coachId: string,
  answer: "yes" | "no",
  now = Date.now(),
): Promise<ChatAnswerOutcome> {
  const admin = createAdminSupabaseClient() as SupabaseClient;
  const { data: rows, error } = await admin
    .from("analytics_pending_confirmations")
    .select("id, payload, created_at, resolved_at, status")
    .eq("user_id", userId)
    .eq("coach_id", coachId)
    .order("created_at", { ascending: false })
    .limit(5);
  if (error || !Array.isArray(rows) || rows.length === 0) return { outcome: "none" };
  const newest = rows[0];
  // The newest card was just answered (a tap, then a typed "evet"): nothing new to do.
  if (newest.status !== "pending") {
    const answeredAt = Date.parse(String(newest.resolved_at ?? newest.created_at));
    const recent = Number.isFinite(answeredAt) && now - answeredAt <= RECENT_ANSWER_MS;
    if (
      recent &&
      (newest.status === "confirmed" || newest.status === "rejected" || newest.status === "applying")
    ) {
      return { outcome: "already", pendingId: String(newest.id), status: newest.status };
    }
  }
  const data = rows.find(
    (row) => row.status === "pending" && !pendingAnalyticsIsExpired(String(row.created_at), now),
  );
  if (!data?.id) return { outcome: "none" };
  const pendingId = String(data.id);
  if (answer === "no") {
    await rejectPendingAnalytics(userId, pendingId);
    return { outcome: "rejected", pendingId };
  }
  await confirmPendingAnalytics(userId, pendingId);
  const payload =
    data.payload && typeof data.payload === "object"
      ? (data.payload as PendingAnalyticsPayload)
      : null;
  return { outcome: "confirmed", pendingId, payload };
}

/** Confirm the newest open card of this coach (chat "evet"); null when none. */
export async function confirmLatestPendingAnalytics(
  userId: string,
  coachId: string,
): Promise<PendingAnalyticsPayload | null> {
  const result = await answerLatestPendingAnalytics(userId, coachId, "yes");
  return result.outcome === "confirmed" ? (result.payload ?? null) : null;
}

function cardPendingId(payload: unknown): string | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const confirmation = (payload as Record<string, unknown>).confirmation;
  if (!confirmation || typeof confirmation !== "object" || Array.isArray(confirmation)) {
    return null;
  }
  const id = (confirmation as Record<string, unknown>).pendingId;
  return typeof id === "string" ? id : null;
}

/**
 * Mark the card as answered on every chat message that shows it, so the card
 * never asks again after the app is reopened. Only messages that carry this
 * card are touched (not the user's photo message beside it).
 */
async function stampConfirmationOnChatMessages(params: {
  admin: SupabaseClient;
  userId: string;
  pendingId: string;
  status: "confirmed" | "rejected";
  messageId?: string | null;
  sourceMessageId?: string | null;
}): Promise<void> {
  try {
    const rows = new Map<string, unknown>();
    const ids = [params.messageId, params.sourceMessageId].filter(
      (id): id is string => typeof id === "string" && id.length > 0,
    );
    if (ids.length > 0) {
      const { data: linked, error: linkedError } = await params.admin
        .from("chat_messages")
        .select("id, payload")
        .eq("user_id", params.userId)
        .in("id", ids);
      if (linkedError) throw new Error(linkedError.message);
      for (const row of linked ?? []) {
        if (row?.id && cardPendingId(row.payload) === params.pendingId) {
          rows.set(String(row.id), row.payload);
        }
      }
    }
    const { data: matched, error: matchError } = await params.admin
      .from("chat_messages")
      .select("id, payload")
      .eq("user_id", params.userId)
      .eq("payload->confirmation->>pendingId", params.pendingId)
      .limit(8);
    if (matchError) throw new Error(matchError.message);
    for (const row of matched ?? []) {
      if (row?.id) rows.set(String(row.id), row.payload);
    }

    for (const [messageId, payload] of rows) {
      const next = mergeConfirmationStamp(payload, params.status);
      const { error: updateError } = await params.admin
        .from("chat_messages")
        .update({ payload: next as Json })
        .eq("id", messageId)
        .eq("user_id", params.userId);
      if (updateError) throw new Error(updateError.message);
    }
  } catch (error) {
    logger.warn("[analytics-confirmation] failed to stamp chat payload", {
      pendingId: params.pendingId,
      error: error instanceof Error ? error.message : "unknown",
    });
  }
}

/**
 * One workout a day: when the "I did this" button (or another card) saved
 * today's workout after this card was offered, confirming it adds the burn
 * but not a second workout.
 */
async function dropWorkoutIfAlreadyLogged(
  admin: SupabaseClient,
  userId: string,
  pendingId: string,
  payload: unknown,
): Promise<void> {
  const card = payload as PendingAnalyticsPayload | null;
  if (card?.workoutOncePerDay !== true || !card.delta?.workoutsCompleted) return;
  try {
    if ((await readTodayWorkoutCount(userId)) < 1) return;
  } catch {
    return; // Unknown: save as offered rather than block the confirm.
  }
  const rest = { ...card.delta };
  delete rest.workoutsCompleted;
  const { error } = await admin
    .from("analytics_pending_confirmations")
    .update({ payload: { ...card, delta: rest } })
    .eq("id", pendingId)
    .eq("user_id", userId)
    .eq("status", "pending");
  if (error) {
    logger.warn("[analytics-confirm] could not drop the repeat workout", {
      error: error.message,
    });
  }
}

export async function confirmPendingAnalytics(
  userId: string,
  pendingId: string,
): Promise<void> {
  const admin = createAdminSupabaseClient() as SupabaseClient;
  const { data: pending, error: readError } = await admin
    .from("analytics_pending_confirmations")
    .select("payload, message_id, source_message_id, status, created_at")
    .eq("id", pendingId)
    .eq("user_id", userId)
    .maybeSingle();
  if (readError) {
    throw new ApiError("INTERNAL_ERROR", "Could not read the confirmation.");
  }
  if (!pending) {
    throw new ApiError("NOT_FOUND", "No pending record awaiting confirmation was found.", {
      reason: "missing",
    });
  }
  if (pending.status === "rejected") {
    // A card the user skipped never saves later (a "yes" after "no").
    await stampConfirmationOnChatMessages({
      admin,
      userId,
      pendingId,
      status: "rejected",
      messageId: pending.message_id,
      sourceMessageId: pending.source_message_id,
    });
    throw new ApiError("CONFLICT", "This card was skipped.", { reason: "rejected" });
  }
  if (pending.status === "pending" && pendingAnalyticsIsExpired(pending.created_at)) {
    throw new ApiError("NOT_FOUND", "This card has expired.", { reason: "expired" });
  }

  if (pending.status === "confirmed") {
    // Retry after a slow first try: already saved, so this is a success.
    await stampConfirmationOnChatMessages({
      admin,
      userId,
      pendingId,
      status: "confirmed",
      messageId: pending.message_id,
      sourceMessageId: pending.source_message_id,
    });
    return;
  }

  await dropWorkoutIfAlreadyLogged(admin, userId, pendingId, pending.payload);

  try {
    await writeConfirmAnalyticsPending(userId, pendingId);
  } catch (error) {
    // Two answers at once (button and a typed "evet", or two devices): the
    // other one saved it first. That is a success, not "not found".
    if (!(error instanceof ApiError) || error.code !== "NOT_FOUND") throw error;
    const { data: after } = await admin
      .from("analytics_pending_confirmations")
      .select("status")
      .eq("id", pendingId)
      .eq("user_id", userId)
      .maybeSingle();
    if (after?.status === "rejected") {
      throw new ApiError("CONFLICT", "This card was skipped.", { reason: "rejected" });
    }
    if (after?.status !== "confirmed") throw error;
    await stampConfirmationOnChatMessages({
      admin,
      userId,
      pendingId,
      status: "confirmed",
      messageId: pending.message_id,
      sourceMessageId: pending.source_message_id,
    });
    return;
  }
  await stampConfirmationOnChatMessages({
    admin,
    userId,
    pendingId,
    status: "confirmed",
    messageId: pending.message_id,
    sourceMessageId: pending.source_message_id,
  });

  const payload =
    pending.payload && typeof pending.payload === "object"
      ? (pending.payload as {
          meal?: { calories?: number; protein?: number; carbs?: number; fat?: number };
          patch?: Record<string, number>;
          delta?: { waterLiters?: number; workoutsCompleted?: number };
          summary?: string;
        })
      : null;
  // The confirm RPC already applied any water in the card (delta or older
  // patch); a second write here overwrote water logged in between.
  await Promise.all([
    invalidateUserReadCaches(userId),
    invalidateHomeBundleCache(userId),
  ]).catch((error) => {
    logger.warn("[analytics-confirmation] cache invalidation failed", {
      pendingId,
      error: error instanceof Error ? error.message : "unknown",
    });
  });
  await emitConfirmedEvents(userId, payload);
}

async function emitConfirmedEvents(
  userId: string,
  payload: {
    meal?: { calories?: number; protein?: number; carbs?: number; fat?: number };
    patch?: Record<string, number>;
    delta?: { waterLiters?: number; workoutsCompleted?: number };
    summary?: string;
  } | null,
): Promise<void> {
  if (payload?.meal) {
    await emitKaiosEventBestEffort({
      category: "nutrition",
      type: "meal_saved",
      userId,
      payload: { meal: payload.meal },
      at: new Date().toISOString(),
    });
    emitProductEvent({
      name: "activation.first_meal_logged",
      userId,
      properties: { action: "meal", first: true },
      idempotencyKey: productEventIdempotencyKey([
        "activation.first_meal_logged",
        userId,
      ]),
    });
    emitFirstActivation("activation.first_scan_confirmed", userId, "scan");
  }
  const workouts = Number(
    payload?.delta?.workoutsCompleted ??
      payload?.patch?.workoutsCompleted ??
      payload?.patch?.workouts_completed,
  );
  if (Number.isFinite(workouts) && workouts > 0) {
    await emitKaiosEventBestEffort({
      category: "training",
      type: "workout_completed",
      userId,
      payload: { summary: payload?.summary ?? "workout_completed" },
      at: new Date().toISOString(),
    });
  }
  const water = Number(
    payload?.delta?.waterLiters ?? payload?.patch?.waterLiters ?? payload?.patch?.water_liters,
  );
  if (Number.isFinite(water) && water > 0) {
    await emitKaiosEventBestEffort({
      category: "hydration",
      type: "hydration_recorded",
      userId,
      payload: { liters: water },
      at: new Date().toISOString(),
    });
  }
}

export async function rejectPendingAnalytics(
  userId: string,
  pendingId: string,
): Promise<void> {
  const admin = createAdminSupabaseClient() as SupabaseClient;
  const { data, error } = await admin
    .from("analytics_pending_confirmations")
    .update({ status: "rejected", resolved_at: new Date().toISOString() })
    .eq("id", pendingId)
    .eq("user_id", userId)
    .eq("status", "pending")
    .select("id, message_id, source_message_id");

  if (error) {
    throw new ApiError("INTERNAL_ERROR", "Could not reject the confirmation.");
  }
  if (!data || data.length === 0) {
    const { data: existing } = await admin
      .from("analytics_pending_confirmations")
      .select("status, message_id, source_message_id")
      .eq("id", pendingId)
      .eq("user_id", userId)
      .maybeSingle();
    if (existing?.status === "confirmed" || existing?.status === "rejected") {
      await stampConfirmationOnChatMessages({
        admin,
        userId,
        pendingId,
        status: existing.status,
        messageId: existing.message_id,
        sourceMessageId: existing.source_message_id,
      });
      return;
    }
    throw new ApiError("NOT_FOUND", "No pending record awaiting confirmation was found.");
  }
  await stampConfirmationOnChatMessages({
    admin,
    userId,
    pendingId,
    status: "rejected",
    messageId: data[0]?.message_id,
    sourceMessageId: data[0]?.source_message_id,
  });
  emitProductEvent({
    name: "scan.rejected",
    userId,
    properties: { scan_type: "meal", action: "reject" },
    idempotencyKey: productEventIdempotencyKey(["scan.rejected", userId, pendingId]),
  });
  await recordScanCorrection({
    userId,
    pendingId,
    action: "reject",
  });
}

export async function correctPendingAnalytics(
  userId: string,
  pendingId: string,
  edit: ConfirmationEdit,
): Promise<void> {
  const admin = createAdminSupabaseClient() as SupabaseClient;
  const { data: pending, error: readError } = await admin
    .from("analytics_pending_confirmations")
    .select("payload, status, created_at")
    .eq("id", pendingId)
    .eq("user_id", userId)
    .maybeSingle();
  if (readError) {
    throw new ApiError("INTERNAL_ERROR", "Could not read the confirmation.");
  }
  if (!pending) {
    throw new ApiError("NOT_FOUND", "No pending record awaiting confirmation was found.", {
      reason: "missing",
    });
  }
  // A retry after the first try already saved: confirm is idempotent.
  if (pending.status !== "pending") {
    await confirmPendingAnalytics(userId, pendingId);
    return;
  }
  if (pendingAnalyticsIsExpired(pending.created_at)) {
    throw new ApiError("NOT_FOUND", "This card has expired.", { reason: "expired" });
  }
  const current =
    pending.payload && typeof pending.payload === "object"
      ? (pending.payload as PendingAnalyticsPayload)
      : { summary: "corrected entry" };
  const next = applyConfirmationEdit(current, edit);
  if (next.meal) next.meal = sanitizeMealMacros(next.meal);
  const { error: updateError } = await admin
    .from("analytics_pending_confirmations")
    .update({
      payload: next as unknown as Json,
    })
    .eq("id", pendingId)
    .eq("user_id", userId)
    .eq("status", "pending");
  if (updateError) {
    throw new ApiError("INTERNAL_ERROR", "Could not save the edit.");
  }
  if (edit.kind === "meal" && next.meal) {
    await recordScanCorrection({
      userId,
      pendingId,
      action: "correct",
      meal: next.meal,
    });
    emitProductEvent({
      name: "scan.corrected",
      userId,
      properties: { scan_type: "meal", action: "correct" },
      idempotencyKey: productEventIdempotencyKey(["scan.corrected", userId, pendingId]),
    });
  }
  await confirmPendingAnalytics(userId, pendingId);
}

/** Open cards the user has not answered yet, newest first (Analiz page tray). */
export async function listOpenPendingAnalytics(
  userId: string,
  limit = 10,
): Promise<Array<ChatConfirmationPayload & { coachId: string }>> {
  // K-055: the caller's own cards, read under RLS (analytics_pending_own).
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("analytics_pending_confirmations")
    .select("id, coach_id, payload, created_at")
    .eq("user_id", userId)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) {
    throw new ApiError("INTERNAL_ERROR", "Could not load open cards.");
  }
  const now = Date.now();
  return (data ?? [])
    .filter((row) => !pendingAnalyticsIsExpired(String(row.created_at), now))
    .filter((row) => row.payload && typeof row.payload === "object")
    .map((row) => ({
      ...confirmationCardFromPending(
        String(row.id),
        row.payload as PendingAnalyticsPayload,
        String(row.created_at),
      ),
      coachId: String(row.coach_id),
    }));
}

async function recordScanCorrection(params: {
  userId: string;
  pendingId: string;
  action: "confirm" | "reject" | "correct";
  meal?: { calories: number; protein: number; carbs: number; fat: number };
}): Promise<void> {
  const admin = createAdminSupabaseClient();
  await admin.from("scan_corrections").insert({
    user_id: params.userId,
    pending_id: params.pendingId,
    scan_type: "meal",
    action: params.action,
    calories: params.meal?.calories ?? null,
    protein: params.meal?.protein ?? null,
    carbs: params.meal?.carbs ?? null,
    fat: params.meal?.fat ?? null,
  });
}

export async function linkPendingConfirmationToMessage(params: {
  userId: string;
  pendingId: string;
  messageId: string;
}): Promise<void> {
  const admin = createAdminSupabaseClient() as SupabaseClient;
  const { data, error } = await admin
    .from("analytics_pending_confirmations")
    .update({ message_id: params.messageId, source_message_id: params.messageId })
    .eq("id", params.pendingId)
    .eq("user_id", params.userId)
    .select("id");

  if (error) {
    throw new ApiError("INTERNAL_ERROR", "Could not link the consent record.");
  }
  void data;
}
