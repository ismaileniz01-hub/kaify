/**
 * Loads what a coach reply needs (history, profile, safety and coaching
 * state) and settles its token quota. Split out of chat.service.ts (K-110).
 */
import { safetyValueForPrompt } from "@/lib/kaios/memory/safety-facts";
import type { AdminSupabaseClient } from "@/lib/supabase/admin";
import { logger } from "@/lib/logger";
import {
  decryptMessageRow,
  decryptMessageRows,
  decryptSafetyField,
} from "@/lib/security/field-crypto";
import { resolveLocale } from "@/lib/i18n/dictionary";
import { formatTrustedProfileContext } from "@/lib/ai/chat-context";
import { readSafetyProfile } from "@/lib/kaios/context/safety-profile";
import { isUnder18 } from "@/lib/date-utils";
import { prioritizeTeamFactLines } from "@/lib/kaios/context/physique-summary";
import { peekQuota, refundQuota, settleQuota } from "@/lib/ai/quota-guard";
import { CONTEXT_BUDGET } from "@/lib/ai/budget";
import { type CoachId } from "@/lib/kaios/routing/intent";
import { coachRetryLine } from "@/lib/kaios/coach-retry";
import type { ChatTurn } from "@/lib/ai/types";
import type { SseChunk } from "@/lib/api/sse";
import type { ProfileGenderValue } from "@/lib/profile-mapper";
import { parseGenderInput } from "@/lib/profile-mapper";
import type { Database } from "@/lib/types/database.types";

type CoachingStateRow =
  Database["public"]["Tables"]["user_coaching_state"]["Row"];

const CONTEXT_TURNS = CONTEXT_BUDGET.historyTurns;
const CONTEXT_STEP = CONTEXT_BUDGET.historyStep;

/** Soft-block when multiple injection phrases match (avoids single-keyword false positives). */
export const INJECTION_SOFT_BLOCK_SCORE = 3;

/**
 * K-026: the "please try again" line is shown to the user but never stored as
 * a coach reply. Stored, it polluted history and model context, and a retry
 * of the same message would replay it as if it were the answer (K-027).
 */
export async function persistAndDoneCoachRetry(params: {
  userId: string;
  coachId: string;
  locale: string;
  replyToMessageId?: string | null;
}): Promise<SseChunk> {
  const content = coachRetryLine(params.locale);
  return {
    event: "done",
    data: {
      messageId: null,
      userMessageId: params.replyToMessageId ?? null,
      messageType: "text",
      payload: null,
      content,
    },
  };
}

function trimHistoryContent(
  content: string,
  role: "user" | "coach",
): string {
  const max =
    role === "user"
      ? CONTEXT_BUDGET.historyUserChars
      : CONTEXT_BUDGET.historyCoachChars;
  if (content.length <= max) return content;
  return `${content.slice(0, max - 1)}…`;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export async function getProfileLocaleAndSafety(
  admin: AdminSupabaseClient,
  userId: string,
): Promise<{
  savedLocale: string;
  /** IANA zone for local dates (memory block "today"). */
  timezone: string;
  allergies: string | null;
  createdAt: string | null;
  userGender: ProfileGenderValue | null;
  experienceLevel: string | null;
  trainingDaysPerWeek: number | null;
  activityLevel: string | null;
  heightCm: number | null;
  weightKg: number | null;
  dietaryPreference: string | null;
  dislikedFoods: string | null;
  healthConditions: string | null;
  equipmentAccess: string | null;
  primaryGoal: string | null;
  under18: boolean;
  trainingHistory: string | null;
  isNatural: boolean | null;
  countryCode: string | null;
  bio: string | null;
  unitSystem: string | null;
}> {
  const [data, { data: settings }, { data: equipment }, trainingHistory] = await Promise.all([
    readSafetyProfile("chat.profile", () =>
      admin
        .from("profiles")
        .select(
          "locale, timezone, allergies, created_at, gender, birth_date, experience_level, training_days_per_week, activity_level, height_cm, weight_kg, dietary_preference, disliked_foods, health_conditions, is_natural, country_code, bio",
        )
        .eq("id", userId)
        .maybeSingle(),
    ),
    admin
      .from("user_settings")
      .select("primary_goal, unit_system")
      .eq("user_id", userId)
      .maybeSingle(),
    // Separate query keeps chat compatible while the additive migration rolls out.
    admin
      .from("profiles")
      .select("equipment_access")
      .eq("id", userId)
      .maybeSingle(),
    readTrainingHistory(admin, userId),
  ]);
  const parsed = data?.gender ? parseGenderInput(data.gender) : null;
  const userGender =
    parsed === "male" || parsed === "female" ? parsed : null;
  const experienceLevel =
    typeof data?.experience_level === "string" && data.experience_level.trim()
      ? data.experience_level.trim()
      : null;
  const activityLevel =
    typeof data?.activity_level === "string" && data.activity_level.trim()
      ? data.activity_level.trim()
      : null;
  const dietaryPreference =
    typeof data?.dietary_preference === "string" &&
    data.dietary_preference.trim()
      ? data.dietary_preference.trim()
      : null;
  return {
    savedLocale: resolveLocale(data?.locale),
    timezone:
      typeof data?.timezone === "string" && data.timezone.trim() ? data.timezone : "UTC",
    under18: isUnder18(data?.birth_date),
    allergies: decryptSafetyField(data?.allergies, "profiles.allergies")?.trim() || null,
    createdAt:
      typeof data?.created_at === "string" ? data.created_at : null,
    userGender,
    experienceLevel,
    trainingDaysPerWeek:
      typeof data?.training_days_per_week === "number"
        ? data.training_days_per_week
        : null,
    activityLevel,
    heightCm: typeof data?.height_cm === "number" ? data.height_cm : null,
    weightKg: typeof data?.weight_kg === "number" ? data.weight_kg : null,
    dietaryPreference,
    dislikedFoods:
      typeof data?.disliked_foods === "string" ? data.disliked_foods : null,
    healthConditions:
      typeof data?.health_conditions === "string"
        ? decryptSafetyField(data.health_conditions, "profiles.health_conditions")
        : null,
    equipmentAccess:
      typeof equipment?.equipment_access === "string"
        ? equipment.equipment_access
        : null,
    primaryGoal:
      typeof settings?.primary_goal === "string" && settings.primary_goal.trim()
        ? settings.primary_goal.trim()
        : null,
    trainingHistory,
    isNatural: typeof data?.is_natural === "boolean" ? data.is_natural : null,
    countryCode: typeof data?.country_code === "string" ? data.country_code : null,
    bio: typeof data?.bio === "string" ? data.bio : null,
    unitSystem: typeof settings?.unit_system === "string" ? settings.unit_system : null,
  };
}

/**
 * profiles.training_history (sign-up "how long have you been training").
 * Its own query and never throws, so chat keeps working while the column's
 * migration rolls out.
 */
export async function readTrainingHistory(
  admin: AdminSupabaseClient,
  userId: string,
): Promise<string | null> {
  try {
    const { data, error } = await admin
      .from("profiles")
      .select("training_history")
      .eq("id", userId)
      .maybeSingle();
    if (error) return null;
    const value = (data as { training_history?: unknown } | null)?.training_history;
    return typeof value === "string" ? value : null;
  } catch {
    return null;
  }
}

export async function getCoachingState(
  admin: AdminSupabaseClient,
  userId: string,
): Promise<CoachingStateRow | null> {
  const { data } = await admin
    .from("user_coaching_state")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) return null;
  return {
    ...data,
    injury_notes: decryptSafetyField(data.injury_notes, "user_coaching_state.injury_notes"),
  };
}

export function buildStateSummary(
  state: CoachingStateRow | null,
  fitnessContext?: string,
  extras?: {
    /** Permanent safety facts told in chat (safety-facts.service). */
    safetyFactLines?: string[];
    allergies?: string | null;
    familiarityStage?: string | null;
    userGender?: ProfileGenderValue | null;
    experienceLevel?: string | null;
    trainingDaysPerWeek?: number | null;
    activityLevel?: string | null;
    heightCm?: number | null;
    weightKg?: number | null;
    dietaryPreference?: string | null;
    dislikedFoods?: string | null;
    healthConditions?: string | null;
    equipmentAccess?: string | null;
    primaryGoal?: string | null;
    crossCoachSnapshot?: string | null;
    under18?: boolean;
    trainingHistory?: string | null;
    isNatural?: boolean | null;
    countryCode?: string | null;
    bio?: string | null;
    unitSystem?: string | null;
  },
): string {
  const parts: string[] = [];
  const profileContext = formatTrustedProfileContext({
    trainingHistory: extras?.trainingHistory,
    isNatural: extras?.isNatural,
    countryCode: extras?.countryCode,
    bio: extras?.bio,
    under18: extras?.under18,
    primaryGoal: extras?.primaryGoal,
    experienceLevel: extras?.experienceLevel,
    trainingDaysPerWeek: extras?.trainingDaysPerWeek,
    activityLevel: extras?.activityLevel,
    heightCm: extras?.heightCm,
    weightKg: extras?.weightKg,
    unitSystem: extras?.unitSystem,
    dietaryPreference: extras?.dietaryPreference,
    dislikedFoods: extras?.dislikedFoods,
    healthConditions: extras?.healthConditions,
    equipmentAccess: extras?.equipmentAccess,
  });
  if (profileContext) parts.push(profileContext);
  if (extras?.under18) parts.push("user_age_band: under_18");
  if (extras?.allergies) parts.push(`allergies: ${safetyValueForPrompt(extras.allergies)}`);
  for (const line of extras?.safetyFactLines ?? []) parts.push(line);
  if (extras?.userGender === "male") parts.push("user_gender: male");
  if (extras?.userGender === "female") parts.push("user_gender: female");
  if (state?.injury_notes) {
    parts.push(`injuries/limitations: ${safetyValueForPrompt(state.injury_notes)}`);
  }
  if (extras?.crossCoachSnapshot && extras.crossCoachSnapshot.trim()) {
    parts.push(extras.crossCoachSnapshot.trim());
  }
  if (state?.last_workout_summary)
    parts.push(`alex_last_workout: ${state.last_workout_summary}`);
  if (state && state.training_focus.length > 0)
    parts.push(`training_focus: ${state.training_focus.join(", ")}`);
  if (state?.motivation_style) parts.push(`motivation style: ${state.motivation_style}`);
  if (extras?.familiarityStage && extras.familiarityStage !== "unknown") {
    parts.push(`familiarity_stage: ${extras.familiarityStage}`);
  } else if (extras?.familiarityStage === "unknown") {
    parts.push("familiarity_stage: unknown");
  }
  if (fitnessContext && fitnessContext.trim().length > 0) {
    parts.push(fitnessContext);
  }
  return parts.join("; ");
}

/**
 * Where the history window starts, counted from the oldest message, given
 * `total` messages. It moves only in steps, so the same messages open the
 * window for several exchanges in a row and the prompt cache keeps reading
 * them. Exported for tests.
 */
export function historyWindowStart(total: number, min: number, step: number): number {
  if (total <= min || step <= 0) return 0;
  return Math.floor((total - min) / step) * step;
}

export async function fetchRecentTurns(
  admin: AdminSupabaseClient,
  userId: string,
  coachId: string,
): Promise<ChatTurn[]> {
  const { data, error, count } = await admin
    .from("chat_messages")
    .select("sender, content, created_at", { count: "exact" })
    .eq("user_id", userId)
    .eq("coach_id", coachId)
    .eq("thread_type", "direct")
    .order("created_at", { ascending: false })
    .limit(CONTEXT_TURNS + CONTEXT_STEP - 1);

  if (error) {
    logger.error("[chat.service] history error", { error: error.message });
    return [];
  }

  // The newest rows, oldest first, starting at the aligned window start.
  const fetched = decryptMessageRows(data).reverse();
  const total = typeof count === "number" ? count : fetched.length;
  const keep = total - historyWindowStart(total, CONTEXT_TURNS, CONTEXT_STEP);
  const rows = fetched.slice(Math.max(0, fetched.length - keep));
  const turns: ChatTurn[] = [];
  for (const row of rows) {
    if (!row.content) continue;
    if (row.sender === "user") {
      turns.push({
        role: "user",
        content: trimHistoryContent(row.content, "user"),
        at: row.created_at,
      });
    } else if (row.sender === "coach") {
      turns.push({
        role: "assistant",
        content: trimHistoryContent(row.content, "coach"),
        at: row.created_at,
      });
    }
  }
  return turns;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export type StreamReplyParams = {
  userId: string;
  coachId: string;
  message: string;
  /** Authenticated UI locale for this turn; resolved against supported locales. */
  explicitLocale?: string | null;
  /** Tokens already reserved by the route before streaming starts. */
  tokensReserved?: number;
  /** Client Idempotency-Key — unique per user so retries do not insert twice. */
  clientIdempotencyKey?: string | null;
  /** Optional client-generated UUID so the UI can delete the user bubble immediately. */
  clientMessageId?: string | null;
  /** Client disconnect / request abort — must cancel the provider fetch. */
  signal?: AbortSignal;
};

/** K-027: the coach reply linked to one user message (exported for tests). */
export async function findCoachReplyTo(
  admin: AdminSupabaseClient,
  params: { userId: string; coachId: string },
  userMessageId: string | null,
): Promise<{ id: string; content: string | null; message_type: string; payload: unknown } | null> {
  if (!userMessageId) return null;
  const { data } = await admin
    .from("chat_messages")
    .select("id, content, message_type, payload")
    .eq("user_id", params.userId)
    .eq("coach_id", params.coachId)
    .eq("sender", "coach")
    .eq("reply_to_message_id", userMessageId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ? decryptMessageRow(data) : null;
}

export async function lookupExistingUserMessageId(
  admin: AdminSupabaseClient,
  params: {
    userId: string;
    clientIdempotencyKey?: string | null;
    clientMessageId?: string | null;
  },
): Promise<string | null> {
  if (params.clientIdempotencyKey) {
    const { data } = await admin
      .from("chat_messages")
      .select("id")
      .eq("user_id", params.userId)
      .eq("client_idempotency_key", params.clientIdempotencyKey)
      .maybeSingle();
    if (data?.id) return data.id;
  }
  if (params.clientMessageId) {
    const { data } = await admin
      .from("chat_messages")
      .select("id")
      .eq("user_id", params.userId)
      .eq("id", params.clientMessageId)
      .maybeSingle();
    if (data?.id) return data.id;
  }
  return null;
}

export function asCoachId(coachId: string): CoachId | null {
  if (
    coachId === "alex" ||
    coachId === "maya" ||
    coachId === "leo" ||
    coachId === "kai"
  ) {
    return coachId;
  }
  return null;
}

/** Compact cross-coach facts — never ownership labels or teammate personality. */
export function compactTeamFacts(snapshot: string): string[] {
  return prioritizeTeamFactLines(snapshot, 10);
}

export async function settleChatQuota(params: {
  userId: string;
  tokensReserved: number;
  totalTokens: number;
  locale?: string;
}) {
  const reserved = params.tokensReserved;
  const extraTokens = params.totalTokens - reserved;
  if (extraTokens > 0) {
    return (
      (await settleQuota({
        userId: params.userId,
        resource: "text_tokens",
        amount: extraTokens,
      })) ??
      (await peekQuota({
        userId: params.userId,
        resource: "text_tokens",
        locale: params.locale,
      }))
    );
  }
  if (extraTokens < 0) {
    await refundQuota({
      userId: params.userId,
      resource: "text_tokens",
      amount: -extraTokens,
    });
  }
  return peekQuota({
    userId: params.userId,
    resource: "text_tokens",
    locale: params.locale,
  });
}
