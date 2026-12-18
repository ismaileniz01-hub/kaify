import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { encryptMessageContent } from "@/lib/security/field-crypto";
import { resolveLocale } from "@/lib/i18n/dictionary";
import { createPendingAnalyticsConfirmation } from "@/lib/services/analytics-confirmation.service";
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
  pendingId: string;
  summary: string;
  patch: Record<string, number>;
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

  const content =
    locale === "tr"
      ? `Harika iş! Analiz sayfana şunu eklememi onaylıyor musun? ${params.summary}`
      : locale === "de"
        ? `Starke Arbeit! Soll ich das zu deiner Analyse hinzufügen? ${params.summary}`
        : locale === "es"
          ? `¡Buen trabajo! ¿Lo añado a tu analítica? ${params.summary}`
          : locale === "ar"
            ? `عمل رائع! هل أضيف هذا إلى تحليلك؟ ${params.summary}`
            : `Great work! Should I add this to your analytics? ${params.summary}`;

  const confirmationData = {
    confirmation: {
      pendingId: params.pendingId,
      summary: params.summary,
      patch: params.patch,
    },
  };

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
  content: string;
  messageId: string;
};

export async function requestPhotoAnalyticsConfirmation(params: {
  userId: string;
  coachId: string;
  meal?: { calories: number; protein: number; carbs: number; fat: number };
  bodyScore?: number;
  attachToMessageId?: string | null;
  waterLiters?: number;
}): Promise<PhotoAnalyticsConfirmation | null> {
  const summary = params.meal
    ? buildSummary({
        caloriesConsumed: params.meal.calories,
        proteinG: params.meal.protein,
        carbsG: params.meal.carbs,
        fatG: params.meal.fat,
        ...(params.waterLiters != null ? { waterLiters: params.waterLiters } : {}),
      })
    : params.bodyScore != null
      ? `body score ${params.bodyScore}/100`
      : "";

  if (!summary) return null;

  // Meal confirms are additive only — never also send an absolute SET patch
  // (that double-counted macros: patch then addMeal).
  const pendingId = await createPendingAnalyticsConfirmation({
    userId: params.userId,
    coachId: params.coachId,
    source: "photo",
    payload: {
      summary,
      ...(params.meal ? { meal: params.meal } : {}),
      ...(params.waterLiters != null
        ? { patch: { waterLiters: params.waterLiters } }
        : {}),
    },
    sourceMessageId: params.attachToMessageId ?? null,
  });

  const { content, messageId } = await attachConfirmationToMessage({
    userId: params.userId,
    coachId: params.coachId,
    pendingId,
    summary,
    patch: params.meal
      ? {
          caloriesConsumed: params.meal.calories,
          proteinG: params.meal.protein,
          carbsG: params.meal.carbs,
          fatG: params.meal.fat,
        }
      : {},
    attachToMessageId: params.attachToMessageId,
    sourceMessageId: params.attachToMessageId ?? null,
  });

  return { pendingId, summary, content, messageId };
}
