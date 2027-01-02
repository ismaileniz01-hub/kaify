import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { encryptMessageContent } from "@/lib/security/field-crypto";
import { interpolate, loadDict, resolveLocale } from "@/lib/i18n/dictionary";
import { formatNumber } from "@/lib/i18n/format";
import { serverCopy } from "@/lib/i18n/server-copy";
import { confirmationSummaryLine } from "@/lib/analytics/confirmation-client";
import { createPendingAnalyticsCard } from "@/lib/services/analytics-confirmation.service";
import {
  confirmationCardFromPending,
  type ChatConfirmationPayload,
  type PendingAnalyticsPayload,
} from "@/lib/analytics/confirmation-payload";
import type { Json } from "@/lib/types/database.types";

function buildSummary(patch: Record<string, number>): string {
  const parts: string[] = [];
  if (patch.workoutsCompleted != null) parts.push(`${patch.workoutsCompleted} workout(s)`);
  if (patch.caloriesBurned != null) parts.push(`${patch.caloriesBurned} kcal burned`);
  if (patch.caloriesConsumed != null) parts.push(`${patch.caloriesConsumed} kcal eaten`);
  if (patch.proteinG != null) parts.push(`${patch.proteinG}g protein`);
  if (patch.carbsG != null) parts.push(`${patch.carbsG}g carbs`);
  if (patch.fatG != null) parts.push(`${patch.fatG}g fat`);
  if (patch.waterLiters != null) parts.push(`${patch.waterLiters}L water`);
  return parts.join(", ");
}

async function attachConfirmationToMessage(params: {
  userId: string;
  coachId: string;
  card: ChatConfirmationPayload;
  attachToMessageId?: string | null;
  sourceMessageId?: string | null;
}): Promise<{ content: string; messageId: string }> {
  const admin = createAdminSupabaseClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("locale")
    .eq("id", params.userId)
    .maybeSingle();
  const locale = resolveLocale(profile?.locale);

  const dict = await loadDict(locale);
  const summary = confirmationSummaryLine(
    params.card,
    (key, values) => interpolate(dict[key] ?? key, values),
    (value, digits = 0) => formatNumber(value, locale, { maximumFractionDigits: digits }),
  );
  const content =
    locale === "tr"
      ? `Harika iş! Analiz sayfana şunu eklememi onaylıyor musun? ${summary}`
      : (serverCopy(locale, "card.ask", { summary }) ??
        `Great work! Should I add this to your analytics? ${summary}`);

  // The whole card, so it opens with its numbers after a reload too.
  const confirmationData = { confirmation: params.card };

  if (params.attachToMessageId) {
    const { data: existing } = await admin
      .from("chat_messages")
      .select("payload")
      .eq("id", params.attachToMessageId)
      .maybeSingle();

    const merged: Record<string, unknown> =
      existing?.payload && typeof existing.payload === "object" && !Array.isArray(existing.payload)
        ? { ...(existing.payload as Record<string, unknown>), ...confirmationData }
        : confirmationData;

    await admin
      .from("chat_messages")
      .update({ payload: merged as unknown as Json })
      .eq("id", params.attachToMessageId);

    return { content, messageId: params.attachToMessageId };
  }

  const { data: inserted } = await admin
    .from("chat_messages")
    .insert({
      user_id: params.userId,
      coach_id: params.coachId,
      reply_to_message_id: params.sourceMessageId ?? null,
      thread_type: "direct",
      sender: "coach",
      message_type: "text",
      content: encryptMessageContent(content),
      payload: confirmationData as unknown as Json,
      locale,
    })
    .select("id")
    .single();

  return { content, messageId: inserted?.id ?? "" };
}

export type PhotoAnalyticsConfirmation = {
  pendingId: string;
  summary: string;
  card: ChatConfirmationPayload;
  content: string;
  messageId: string;
};

export async function requestPhotoAnalyticsConfirmation(params: {
  userId: string;
  coachId: string;
  meal?: { calories: number; protein: number; carbs: number; fat: number };
  bodyScore?: number;
  attachToMessageId?: string | null;
  /** Water the user said they drank with the meal; added, never a total. */
  waterDeltaLiters?: number;
}): Promise<PhotoAnalyticsConfirmation | null> {
  const summary = params.meal
    ? buildSummary({
        caloriesConsumed: params.meal.calories,
        proteinG: params.meal.protein,
        carbsG: params.meal.carbs,
        fatG: params.meal.fat,
        ...(params.waterDeltaLiters != null ? { waterLiters: params.waterDeltaLiters } : {}),
      })
    : params.bodyScore != null
      ? `body score ${params.bodyScore}/100`
      : "";

  if (!summary) return null;

  // Meal confirms are additive only — never also send an absolute SET patch
  // (that double-counted macros: patch then addMeal). Water rides as a delta.
  const payload: PendingAnalyticsPayload = {
    summary,
    ...(params.meal ? { meal: params.meal } : {}),
    ...(params.waterDeltaLiters != null && params.waterDeltaLiters > 0
      ? { delta: { waterLiters: params.waterDeltaLiters } }
      : {}),
  };
  // The same photo sent again keeps its one card: a saved meal shows as saved
  // instead of asking again (and being saved twice).
  const { pendingId, status } = await createPendingAnalyticsCard({
    userId: params.userId,
    coachId: params.coachId,
    source: "photo",
    payload,
    sourceMessageId: params.attachToMessageId ?? null,
  });
  const card = confirmationCardFromPending(pendingId, payload, undefined, status);

  const { content, messageId } = await attachConfirmationToMessage({
    userId: params.userId,
    coachId: params.coachId,
    card,
    attachToMessageId: params.attachToMessageId,
    sourceMessageId: params.attachToMessageId ?? null,
  });

  return { pendingId, summary, card, content, messageId };
}
