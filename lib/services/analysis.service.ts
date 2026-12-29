import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { ApiError } from "@/lib/api/errors";
import { logger } from "@/lib/logger";
import {
  decryptSafetyField,
  decryptMessageRows,
  encryptMessageContent,
} from "@/lib/security/field-crypto";
import { ModelRouter, type ImagePipelineResult } from "@/lib/ai/model-router";
import { personaForCoach } from "@/lib/ai/personas";
import { refundQuota, reserveQuota } from "@/lib/ai/quota-guard";
import { toApiError } from "@/lib/ai/errors";
import { prepareVisionImage } from "@/lib/security/image";
import { isUnder18 } from "@/lib/date-utils";
import { getCoachOrThrow } from "@/lib/services/coach.service";
import {
  requestPhotoAnalyticsConfirmation,
  type PhotoAnalyticsConfirmation,
} from "@/lib/ai/coach-analytics";
import {
  extractAnalysisFromPayload,
  fingerprintVisionImage,
  selectReusableVisionRow,
  type StoredVisionRow,
} from "@/lib/kaios/vision/fingerprint";
import { resolveLocale } from "@/lib/i18n/dictionary";
import { resolveActiveLocale } from "@/lib/kaios/localization/resolve";
import { emitKaiosEventBestEffort } from "@/lib/kaios/events";
import { summarizePhysiqueScores } from "@/lib/kaios/context/physique-summary";
import { loadCrossCoachSnapshot } from "@/lib/kaios/context/coach-snapshot";
import { readSafetyProfile } from "@/lib/kaios/context/safety-profile";
import { safetyValueForPrompt } from "@/lib/kaios/memory/safety-facts";
import { loadSafetyFacts, safetyFactLinesForPrompt } from "@/lib/services/safety-facts.service";
import { formatTrustedProfileContext } from "@/lib/ai/chat-context";
import { readTrainingHistory } from "@/lib/services/chat-reply-context";
import { ensureMayaMealWaterReminder } from "@/lib/kaios/maya/meal-water";
import { ensureMayaMealSaveAsk } from "@/lib/kaios/maya/meal-save-ask";
import { relabelMayaMacroLabels } from "@/lib/kaios/maya/macro-labels";
import { parseHydrationLiters } from "@/lib/kaios/analytics/chat-log";
import { resolvePhotoCoachSummary } from "@/lib/ai/photo-summary-fallback";
import { parseGenderInput } from "@/lib/profile-mapper";
import type { ScoreDrift } from "@/lib/ai/consistency";
import type {
  AnalysisMimeType,
  ImageQuality,
  MuscleScores,
  TechnicalAnalysis,
} from "@/lib/validations/analysis.schema";
import type {
  Json,
  MessageType,
  UsageResource,
  WarningTrigger,
} from "@/lib/types/database.types";

type AdminClient = ReturnType<typeof createAdminSupabaseClient>;

export type AnalyzePhotoParams = {
  userId: string;
  coachId: string;
  imageBase64: string;
  mimeType: AnalysisMimeType;
  note?: string;
  explicitLocale?: string;
  clientMessageId?: string;
  signal?: AbortSignal;
};

export type AnalyzePhotoResult = {
  summary: string;
  analysis: TechnicalAnalysis;
  drift: ScoreDrift[];
  quality: ImageQuality;
  warningTrigger: WarningTrigger | null;
  messageId: string | null;
  userMessageId: string | null;
  confirmation: PhotoAnalyticsConfirmation | null;
  visionCalls: number;
  textCalls: number;
  reused: boolean;
};

function resourceForCoach(coachId: "maya" | "leo"): UsageResource {
  return coachId === "maya" ? "maya_photo" : "leo_photo";
}

function extractScores(payload: Json | null): MuscleScores | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return null;
  }
  const analysis = (payload as Record<string, unknown>).analysis;
  if (!analysis || typeof analysis !== "object" || Array.isArray(analysis)) {
    return null;
  }
  const scores = (analysis as Record<string, unknown>).scores;
  if (!scores || typeof scores !== "object" || Array.isArray(scores)) {
    return null;
  }
  const out: MuscleScores = {};
  for (const [key, value] of Object.entries(scores)) {
    if (typeof value === "number") {
      out[key as keyof MuscleScores] = value;
    }
  }
  return out;
}

function extractQuality(payload: Json | null): ImageQuality | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return null;
  }
  const quality = (payload as Record<string, unknown>).quality;
  if (!quality || typeof quality !== "object" || Array.isArray(quality)) {
    return null;
  }
  const score = (quality as Record<string, unknown>).score;
  if (typeof score !== "number" || !Number.isFinite(score)) return null;
  const issues = (quality as Record<string, unknown>).issues;
  const tips = (quality as Record<string, unknown>).tips;
  return {
    score,
    issues: Array.isArray(issues)
      ? issues.filter((v): v is string => typeof v === "string")
      : [],
    tips: Array.isArray(tips)
      ? tips.filter((v): v is string => typeof v === "string")
      : [],
  };
}

async function getLocaleAndAge(
  admin: AdminClient,
  userId: string,
  explicitLocale?: string,
): Promise<{ locale: string; under18: boolean }> {
  const { data } = await admin
    .from("profiles")
    .select("locale, birth_date")
    .eq("id", userId)
    .maybeSingle();
  const savedLocale = resolveLocale(data?.locale);
  const requestedLocale = explicitLocale
    ? resolveLocale(explicitLocale)
    : savedLocale;
  if (explicitLocale && requestedLocale !== savedLocale) {
    await admin
      .from("profiles")
      .update({ locale: requestedLocale })
      .eq("id", userId);
  }
  return {
    locale: resolveActiveLocale({
      savedLocale: requestedLocale,
      fallbackLocale: "en",
    }),
    under18: isUnder18(data?.birth_date),
  };
}

async function loadPhotoUserState(
  admin: AdminClient,
  userId: string,
): Promise<string> {
  const [profile, { data: settings }, snapshot, safetyFacts] = await Promise.all([
    readSafetyProfile("photo.profile", () =>
      admin
        .from("profiles")
        .select(
          "allergies, gender, birth_date, experience_level, training_days_per_week, activity_level, height_cm, weight_kg, dietary_preference, disliked_foods, health_conditions, is_natural, country_code",
        )
        .eq("id", userId)
        .maybeSingle(),
    ),
    admin
      .from("user_settings")
      .select("primary_goal, unit_system")
      .eq("user_id", userId)
      .maybeSingle(),
    loadCrossCoachSnapshot(userId).catch(() => ""),
    loadSafetyFacts(admin, userId),
  ]);
  const trainingHistory = await readTrainingHistory(admin, userId);
  return formatPhotoUserState({
    profile: profile ? { ...profile, training_history: trainingHistory } : null,
    primaryGoal: typeof settings?.primary_goal === "string" ? settings.primary_goal : null,
    unitSystem: settings?.unit_system ?? null,
    snapshot,
    safetyFactLines: safetyFactLinesForPrompt(safetyFacts),
  });
}

/**
 * USER_CONTEXT for a photo comment (Maya meal, Leo body). Allergies, health
 * limits and safety facts told in chat always go in. Exported for tests.
 */
function allergiesLine(value: string | null): string {
  return value && value.trim() ? `allergies: ${safetyValueForPrompt(value.trim())}` : "";
}

export function formatPhotoUserState(input: {
  profile: {
    gender?: unknown;
    experience_level?: string | null;
    training_days_per_week?: number | null;
    activity_level?: string | null;
    height_cm?: number | null;
    weight_kg?: number | null;
    dietary_preference?: string | null;
    disliked_foods?: string | null;
    health_conditions?: string | null;
    allergies?: string | null;
    birth_date?: string | null;
    is_natural?: boolean | null;
    country_code?: string | null;
    training_history?: string | null;
  } | null;
  primaryGoal: string | null;
  unitSystem?: string | null;
  snapshot: string;
  safetyFactLines: string[];
}): string {
  const profile = input.profile;
  const parsed = profile?.gender ? parseGenderInput(String(profile.gender)) : null;
  const under18 = isUnder18(profile?.birth_date ?? null);
  const parts = [
    formatTrustedProfileContext({
      primaryGoal: input.primaryGoal,
      trainingHistory: profile?.training_history ?? null,
      isNatural: typeof profile?.is_natural === "boolean" ? profile.is_natural : null,
      countryCode: profile?.country_code ?? null,
      under18,
      experienceLevel: profile?.experience_level ?? null,
      trainingDaysPerWeek: profile?.training_days_per_week ?? null,
      activityLevel: profile?.activity_level ?? null,
      heightCm: profile?.height_cm ?? null,
      weightKg: profile?.weight_kg ?? null,
      unitSystem: input.unitSystem,
      dietaryPreference: profile?.dietary_preference ?? null,
      dislikedFoods: profile?.disliked_foods ?? null,
      healthConditions: decryptSafetyField(
        profile?.health_conditions ?? null,
        "profiles.health_conditions",
      ),
    }),
    under18 ? "user_age_band: under_18" : "",
    allergiesLine(decryptSafetyField(profile?.allergies ?? null, "profiles.allergies")),
    ...input.safetyFactLines,
    parsed === "male" ? "user_gender: male" : parsed === "female" ? "user_gender: female" : "",
    input.snapshot,
  ].filter((part) => part && part.trim());
  return parts.join("; ");
}

async function getPreviousScores(
  admin: AdminClient,
  userId: string,
  coachId: string,
): Promise<MuscleScores | null> {
  const { data } = await admin
    .from("chat_messages")
    .select("payload")
    .eq("user_id", userId)
    .eq("coach_id", coachId)
    .eq("sender", "coach")
    .eq("message_type", "score")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return extractScores(data?.payload ?? null);
}

async function loadRecentVisionRows(
  admin: AdminClient,
  userId: string,
  coachId: string,
  messageType: MessageType,
): Promise<StoredVisionRow[]> {
  const { data, error } = await admin
    .from("chat_messages")
    .select("id, created_at, content, payload, user_id, coach_id, message_type")
    .eq("user_id", userId)
    .eq("coach_id", coachId)
    .eq("sender", "coach")
    .eq("message_type", messageType)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) {
    logger.warn("[analysis.service] vision reuse lookup failed", {
      error: error.message,
    });
    return [];
  }
  return decryptMessageRows(data as StoredVisionRow[]);
}

function foodHasUsableMacros(analysis: TechnicalAnalysis): boolean {
  const food = analysis.food_analysis;
  if (!food) return false;
  return [food.calories, food.protein, food.carb, food.fat].every(
    (n) => typeof n === "number" && Number.isFinite(n) && n >= 0,
  );
}

/**
 * Water the user said they drank in the photo note ("bir bardak su içtim").
 * A meal photo alone never adds water; the old default glass, stored as a
 * total, overwrote water logged in between.
 */
export function waterDeltaForMealConfirm(note?: string): number | undefined {
  const logged = parseHydrationLiters(note ?? "");
  if (logged == null || logged <= 0) return undefined;
  return Math.min(10, Math.round(logged * 100) / 100);
}

async function queueFoodPhotoConfirmation(params: {
  userId: string;
  coachId: string;
  analysis: TechnicalAnalysis;
  attachToMessageId: string | null;
  note?: string;
}): Promise<PhotoAnalyticsConfirmation | null> {
  if (!foodHasUsableMacros(params.analysis)) return null;
  const food = params.analysis.food_analysis!;
  const waterDeltaLiters = waterDeltaForMealConfirm(params.note);
  return requestPhotoAnalyticsConfirmation({
    userId: params.userId,
    coachId: params.coachId,
    attachToMessageId: params.attachToMessageId,
    meal: {
      calories: food.calories,
      protein: food.protein,
      carbs: food.carb,
      fat: food.fat,
    },
    waterDeltaLiters,
  });
}

/**
 * Photo analysis:
 *  1. Normalize image bytes (fingerprint source).
 *  2. Same-user / same-type fingerprint reuse (no vision call, no extra quota).
 *  3. Else reserve quota → one vision envelope → coach synthesis → persist.
 */
export async function analyzePhoto(
  params: AnalyzePhotoParams,
): Promise<AnalyzePhotoResult> {
  const admin = createAdminSupabaseClient();

  const coach = await getCoachOrThrow(params.coachId);
  const persona = personaForCoach(coach.id);
  if (!persona || !coach.supports_vision) {
    throw new ApiError(
      "VALIDATION_ERROR",
      "This coach does not support photo analysis.",
    );
  }
  const visionCoachId = persona.id;
  const resource = resourceForCoach(visionCoachId);
  const messageType = persona.kind === "food" ? "analysis" : "score";

  const vision = await prepareVisionImage(params.imageBase64);
  const fingerprint = fingerprintVisionImage(vision.base64, vision.mimeType);

  const [{ locale, under18 }, previousScores, priorRows, photoUserState] = await Promise.all([
    getLocaleAndAge(admin, params.userId, params.explicitLocale),
    persona.kind === "body"
      ? getPreviousScores(admin, params.userId, params.coachId)
      : Promise.resolve(null),
    loadRecentVisionRows(admin, params.userId, params.coachId, messageType),
    // K-043: an unreadable profile (allergies, health conditions) stops the
    // request; anything else in the summary is optional.
    loadPhotoUserState(admin, params.userId).catch((error: unknown) => {
      if (error instanceof ApiError) throw error;
      return "";
    }),
  ]);

  const reusedRow = selectReusableVisionRow({
    rows: priorRows,
    fingerprint,
    userId: params.userId,
    coachId: params.coachId,
    messageType,
  });

  const hasCaption = Boolean(params.note?.trim());
  if (reusedRow && !hasCaption) {
    const analysis = extractAnalysisFromPayload(reusedRow.payload);
    const quality = extractQuality(reusedRow.payload);
    if (analysis && quality) {
      let confirmation: PhotoAnalyticsConfirmation | null = null;
      if (persona.kind === "food") {
        try {
          confirmation = await queueFoodPhotoConfirmation({
            userId: params.userId,
            coachId: params.coachId,
            analysis,
            attachToMessageId: reusedRow.id,
            note: params.note,
          });
        } catch (error) {
          logger.error("[analysis.service] reused meal confirmation failed", {
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
      return {
        summary: reusedRow.content ?? "",
        analysis,
        drift: [],
        quality,
        warningTrigger: null,
        messageId: reusedRow.id,
        userMessageId: null,
        confirmation,
        visionCalls: 0,
        textCalls: 0,
        reused: true,
      };
    }
  }

  const usage = await reserveQuota({ userId: params.userId, resource, amount: 1 });

  let result: ImagePipelineResult;
  try {
    result = await ModelRouter.analyzeImagePipeline({
      userId: params.userId,
      persona: persona.id,
      locale,
      image: { base64: vision.base64, mimeType: vision.mimeType },
      previousScores,
      userNote: params.note,
      userState: photoUserState || undefined,
      under18,
      signal: params.signal,
    });
  } catch (error) {
    await refundQuota({ userId: params.userId, resource, amount: 1 });
    throw toApiError(error, locale);
  }

  const polished = resolvePhotoCoachSummary({
    summary: result.summary,
    locale,
    coachId: persona.id,
    kind: persona.kind,
    analysis: result.analysis,
  });

  if (persona.kind === "food") {
    result = {
      ...result,
      summary: relabelMayaMacroLabels({
        text: ensureMayaMealSaveAsk({
          text: ensureMayaMealWaterReminder({
            text: polished,
            locale,
            coachId: "maya",
            intent: "meal_analysis",
            userMessage: params.note,
          }),
          locale,
          coachId: "maya",
          intent: "meal_analysis",
          userMessage: params.note,
        }),
        locale,
        coachId: "maya",
      }),
    };
  } else {
    result = {
      ...result,
      summary: polished,
    };
  }

  const payload = {
    analysis: result.analysis,
    drift: result.drift,
    quality: result.quality,
    image_fingerprint: fingerprint,
    nutrition_provenance: persona.kind === "food" ? "model_estimate" : null,
    score_authority: persona.kind === "body" ? "leo_eval" : null,
  } as unknown as Json;

  const { data: insertedUserPhoto, error: userPhotoError } = await admin
    .from("chat_messages")
    .insert({
      ...(params.clientMessageId ? { id: params.clientMessageId } : {}),
      user_id: params.userId,
      coach_id: params.coachId,
      thread_type: "direct",
      sender: "user",
      message_type: "photo_analysis",
      content: encryptMessageContent(
        params.note && params.note.length > 0 ? params.note : "[photo]",
      ),
      payload: { mimeType: params.mimeType, image_fingerprint: fingerprint } as unknown as Json,
      locale,
    })
    .select("id")
    .single();
  if (userPhotoError) {
    logger.error("[analysis.service] persist user photo error", {
      error: userPhotoError.message,
    });
    await refundQuota({ userId: params.userId, resource, amount: 1 });
    throw new ApiError("INTERNAL_ERROR", "Could not save the photo.");
  }

  const { data: inserted, error: insertError } = await admin
    .from("chat_messages")
    .insert({
      user_id: params.userId,
      coach_id: params.coachId,
      reply_to_message_id: insertedUserPhoto?.id ?? null,
      thread_type: "direct",
      sender: "coach",
      message_type: messageType,
      content: encryptMessageContent(result.summary),
      payload,
      tokens_used: result.usage?.total_tokens ?? 0,
      locale,
    })
    .select("id")
    .single();

  if (insertError || !inserted) {
    logger.error("[analysis.service] persist error", {
      error: insertError?.message ?? "missing row",
    });
    await refundQuota({ userId: params.userId, resource, amount: 1 });
    throw new ApiError("INTERNAL_ERROR", "Could not save the analysis result.");
  }

  if (persona.kind === "body") {
    const lagging = summarizePhysiqueScores(
      result.analysis.scores ?? {},
      result.analysis.overall_score,
    );
    await emitKaiosEventBestEffort({
      category: "physique",
      type: "physique_scored",
      userId: params.userId,
      payload: {
        overall_score: lagging.overall,
        priority: lagging.priority,
        lagging: lagging.lagging,
      },
      at: new Date().toISOString(),
    });
  }

  let confirmation: PhotoAnalyticsConfirmation | null = null;

  if (persona.kind === "food") {
    try {
      confirmation = await queueFoodPhotoConfirmation({
        userId: params.userId,
        coachId: params.coachId,
        analysis: result.analysis,
        attachToMessageId: inserted?.id ?? null,
        note: params.note,
      });
    } catch (error) {
      logger.error("[analysis.service] meal confirmation failed", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return {
    summary: result.summary,
    analysis: result.analysis,
    drift: result.drift,
    quality: result.quality,
    warningTrigger: usage.warning_trigger,
    messageId: inserted?.id ?? null,
    userMessageId: insertedUserPhoto?.id ?? null,
    confirmation,
    visionCalls: result.visionCalls,
    textCalls: result.textCalls,
    reused: false,
  };
}

export { extractFingerprintFromPayload } from "@/lib/kaios/vision/fingerprint";
export { fingerprintVisionImage };
