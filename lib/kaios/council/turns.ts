/**
 * Interactive Coach Council turn machine (KAIOS).
 *
 * One conversational model per turn. Supports await_user.
 * Not a one-shot fake group chat.
 */

import { allowanceTokensForUsage } from "@/lib/ai/cost";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { ApiError } from "@/lib/api/errors";
import { canUseTeamChat } from "@/lib/billing/team-chat-access";
import { ModelRouter } from "@/lib/ai/model-router";
import { TOKEN_BUDGET } from "@/lib/ai/budget";
import {
  peekQuota,
  refundQuota,
  reserveQuota,
  settleQuota,
} from "@/lib/ai/quota-guard";
import { sanitizeUserText, wrapUntrustedInput } from "@/lib/ai/prompt-safety";
import {
  classifyHighRiskMessage,
  highRiskSafetyResponse,
} from "@/lib/ai/high-risk-safety";
import { extractJsonObject } from "@/lib/ai/extract-json";
import type { ChatTurn } from "@/lib/ai/types";
import { mapChatMessageRow, type ChatMessageDTO } from "@/lib/types/domain.types";
import { CHAT_MESSAGE_LIST_COLUMNS } from "@/lib/services/chat-message-columns";
import {
  decryptSafetyField,
  decryptMessageRows,
  encryptMessageContent,
} from "@/lib/security/field-crypto";
import { resolveLocale } from "@/lib/i18n/dictionary";
import { buildReplyLanguageDirective } from "@/lib/i18n/reply-language-directive";
import { getAnalyticsBundle } from "@/lib/services/analytics.service";
import { getStreakStatus } from "@/lib/services/streak-status.service";
import { teamMeetingWeekKey } from "@/lib/team/meeting-week";
import { readTeamDecision, TEAM_DECISION_INTENT, teamDecisionText, type TeamDecision } from "@/lib/team/decision";
import { aiCopy } from "@/lib/ai/ai-copy";
import { lastSevenDaysFacts } from "@/lib/kaios/council/week-facts";
import { loadCrossCoachSnapshot } from "@/lib/kaios/context/coach-snapshot";
import { readSafetyProfile } from "@/lib/kaios/context/safety-profile";
import { safetyValueForPrompt } from "@/lib/kaios/memory/safety-facts";
import {
  loadSafetyFacts,
  persistSafetyFactsFromMessage,
  safetyFactLinesForPrompt,
} from "@/lib/services/safety-facts.service";
import { formatTrustedProfileContext } from "@/lib/ai/chat-context";
import { readTrainingHistory } from "@/lib/services/chat-reply-context";
import { isUnder18 } from "@/lib/date-utils";
import { COUNCIL_CORE, COUNCIL_ROLE_DIGESTS } from "@/lib/kaios/capsules/council";
import { KAI_MODE_COUNCIL } from "@/lib/kaios/capsules/kai";
import { resolveActiveLocale } from "@/lib/kaios/localization/resolve";
import {
  COACH_RULES_CAPSULE,
  CORE_CAPSULE,
  SAFETY_CAPSULE,
  TEXTING_CAPSULE,
} from "@/lib/kaios/capsules";
import {
  SCHEMA_VERSION,
  parseCouncilTurnResponse,
} from "@/lib/kaios/schemas/envelope";
import { emitKaiosEventBestEffort } from "@/lib/kaios/events";
import {
  coachRetryLine,
  isUsableCoachReply,
  sanitizeCoachVisibleText,
  scrubAlexGenderedAddress,
} from "@/lib/kaios/coach-retry";
import { isReplyLanguageMismatch } from "@/lib/i18n/reply-language-guard";
import type { Json } from "@/lib/types/database.types";

export { teamMeetingWeekKey } from "@/lib/team/meeting-week";

type CouncilSpeaker = {
  coachId: "alex" | "maya" | "leo" | "kai";
  text: string;
};

/**
 * Profile and safety facts for the team meeting snapshot. Allergies, health
 * limits and safety facts told in chat always go in: the team plans meals and
 * training too. Exported for tests.
 */
export function councilProfileFacts(input: {
  primaryGoal: string | null;
  unitSystem?: string | null;
  profile: {
    experience_level: string | null;
    training_days_per_week: number | null;
    activity_level: string | null;
    height_cm: number | null;
    weight_kg: number | null;
    dietary_preference: string | null;
    disliked_foods: string | null;
    allergies: string | null;
  };
  healthConditions: string | null;
  equipmentAccess: string | null;
  userGender: string | null;
  safetyFactLines: string[];
  /** Same under-18 rules as 1:1 chat (the team meeting used to miss it). */
  under18?: boolean;
  trainingHistory?: string | null;
  isNatural?: boolean | null;
  countryCode?: string | null;
}): string {
  const p = input.profile;
  return [
    formatTrustedProfileContext({
      primaryGoal: input.primaryGoal,
      trainingHistory: input.trainingHistory,
      isNatural: input.isNatural,
      countryCode: input.countryCode,
      under18: input.under18,
      experienceLevel: p.experience_level,
      trainingDaysPerWeek: p.training_days_per_week,
      activityLevel: p.activity_level,
      heightCm: p.height_cm,
      weightKg: p.weight_kg,
      unitSystem: input.unitSystem,
      dietaryPreference: p.dietary_preference,
      dislikedFoods: p.disliked_foods,
      healthConditions: input.healthConditions,
      equipmentAccess: input.equipmentAccess,
    }),
    input.under18 ? "user_age_band: under_18" : "",
    input.userGender ? `user_gender: ${input.userGender}` : "",
    typeof p.allergies === "string" && p.allergies.trim()
      ? `allergies: ${safetyValueForPrompt(p.allergies.trim())}`
      : "",
    ...input.safetyFactLines,
  ]
    .filter(Boolean)
    .join("; ");
}

export function weeklySnapshot(input: {
  streak: number;
  workouts: string;
  water: number;
  calories: string;
  protein: number;
  week?: string;
  profile?: string;
  teammate?: string;
}): string {
  return [
    `streak:${input.streak}`,
    `training:${input.workouts}`,
    `hydration_l:${input.water}`,
    `calories:${input.calories}`,
    `protein_g:${input.protein}`,
    input.week,
    input.profile,
    input.teammate,
  ]
    .filter((part): part is string => Boolean(part && part.trim()))
    .join("; ");
}

export async function assertTeamChatUnlocked(userId: string): Promise<void> {
  const admin = createAdminSupabaseClient();
  const { data } = await admin.from("profiles").select("tier").eq("id", userId).single();
  if (!canUseTeamChat(data?.tier)) throw new ApiError("FORBIDDEN", aiCopy(undefined, "team_plan"));
}

export async function getTeamChatHistory(userId: string): Promise<ChatMessageDTO[]> {
  const admin = createAdminSupabaseClient();
  const { data, error } = await admin
    .from("chat_messages")
    .select(CHAT_MESSAGE_LIST_COLUMNS)
    .eq("user_id", userId)
    .eq("thread_type", "team")
    .order("created_at", { ascending: false })
    .limit(80);

  if (error) {
    throw new ApiError("INTERNAL_ERROR", "Could not load the team chat.");
  }
  // K-028: the newest 80 (ascending returned the oldest 80 forever).
  return decryptMessageRows(data).reverse().map(mapChatMessageRow);
}

async function releaseTeamMeetingWeek(userId: string, weekStart: string): Promise<void> {
  const admin = createAdminSupabaseClient();
  await admin
    .from("team_meeting_weeks")
    .delete()
    .eq("user_id", userId)
    .eq("week_start", weekStart);
}

async function claimTeamMeetingWeek(userId: string, weekStart: string): Promise<boolean> {
  const admin = createAdminSupabaseClient();
  const { error } = await admin.from("team_meeting_weeks").insert({
    user_id: userId,
    week_start: weekStart,
  });
  if (!error) return true;
  if (error.code === "23505") return false;
  throw new ApiError("INTERNAL_ERROR", "Could not verify the team meeting.");
}

function tryParseCouncilJson(content: string): {
  speakers: CouncilSpeaker[];
  awaitUser: boolean;
  message: string;
  decision: TeamDecision | null;
} | null {
  const extracted = extractJsonObject(content);
  if (!extracted.ok) return null;
  try {
    const raw = extracted.value as unknown;
    const parsed = parseCouncilTurnResponse(raw);
    if (parsed.ok) {
      const data = parsed.data.data;
      const rawSpeakers = data?.speakers ?? [];
      const speakers: CouncilSpeaker[] = rawSpeakers
        .map((s) => {
          const coachId = s.coach;
          const text = s.message;
          if (
            coachId === "alex" ||
            coachId === "maya" ||
            coachId === "leo" ||
            coachId === "kai"
          ) {
            return { coachId, text };
          }
          return null;
        })
        .filter((s): s is CouncilSpeaker => s != null);

      return {
        speakers:
          speakers.length > 0
            ? speakers
            : [{ coachId: "kai", text: parsed.data.message }],
        awaitUser: Boolean(data?.await_user),
        message: parsed.data.message,
        decision: readTeamDecision(data?.decision),
      };
    }

    // Lenient fallback for coachId/text shape if envelope parse fails.
    const obj = raw as {
      message?: string;
      data?: {
        await_user?: boolean;
        speakers?: { coachId?: string; coach?: string; text?: string; message?: string }[];
        decision?: unknown;
      };
      speakers?: { coachId?: string; coach?: string; text?: string; message?: string }[];
      await_user?: boolean;
    };
    const list = obj.data?.speakers ?? obj.speakers ?? [];
    const speakers = list
      .map((s) => {
        const coachId = s.coachId ?? s.coach;
        const text = s.text ?? s.message;
        if (
          typeof text === "string" &&
          (coachId === "alex" ||
            coachId === "maya" ||
            coachId === "leo" ||
            coachId === "kai")
        ) {
          return { coachId, text } as CouncilSpeaker;
        }
        return null;
      })
      .filter((s): s is CouncilSpeaker => s != null);
    if (speakers.length === 0 && typeof obj.message !== "string") return null;
    return {
      speakers:
        speakers.length > 0
          ? speakers
          : [{ coachId: "kai", text: String(obj.message ?? content) }],
      awaitUser: Boolean(obj.data?.await_user ?? obj.await_user),
      message: String(obj.message ?? ""),
      decision: readTeamDecision(obj.data?.decision),
    };
  } catch {
    /* fall through */
  }
  return null;
}

/**
 * Start or continue an interactive Council turn.
 * - No userMessage → opening (await_user typically true)
 * - With userMessage → respond to the user (may decide or keep awaiting)
 */
type WeekClaim = { userId: string; weekStart: string; held: boolean; settled: boolean };

/**
 * Team meeting system turns. The first is the cached prefix and is the same for
 * every user, locale and phase; the second carries what changes by phase and
 * locale, after the cache breakpoint.
 */
export type CouncilPhase = "opening" | "review" | "continue";

const PHASES: Record<CouncilPhase, string> = {
  opening:
    "OPENING: Kai opens briefly, invite the user to check in. Set await_user=true. At most 2 speakers. Do NOT invent the user's reply.",
  // The user's first answer: everyone looks at the week once, and the meeting has a result.
  review:
    "REVIEW: The user just checked in. Alex, Maya and Leo each say in 1-2 short sentences what they see in the week from WEEKLY_SNAPSHOT and the check-in; a coach without any fact to go on asks for the one thing that is missing instead. Then Kai closes. Include data.decision and set await_user=false, unless safety needs an answer first.",
  continue:
    "CONTINUE: Respond to the user's real message. Prefer 1–2 relevant coaches. If this changes the Team Decision, include the new data.decision and set await_user=false; otherwise decision=null and await_user=true.",
};

export function buildCouncilSystem(phase: CouncilPhase, locale: string): [string, string] {
  const system = [
    CORE_CAPSULE,
    SAFETY_CAPSULE,
    COACH_RULES_CAPSULE,
    TEXTING_CAPSULE,
    COUNCIL_CORE,
    COUNCIL_ROLE_DIGESTS,
    KAI_MODE_COUNCIL,
  ].join("\n\n");

  const turnSystem = [
    PHASES[phase],
    buildReplyLanguageDirective(resolveLocale(locale)),
    `Return ONLY JSON: { "schema_version":"${SCHEMA_VERSION}", "coach":"council", "message":"<short kai transition or summary>", "intent":"council_turn", "data": { "await_user": true|false, "speakers":[{ "coach":"kai"|"alex"|"maya"|"leo", "message":"..." }], "decision": null|{ "summary":"<what the team decided, one short sentence>", "priorities":["<at most 3, each a few words the user can do this week>"] } } }`,
  ].join("\n\n");

  return [system, turnSystem];
}

/** Same clean-up as every other line a coach says; null when nothing usable is left. */
function cleanDecision(decision: TeamDecision | null, locale: string): TeamDecision | null {
  if (!decision) return null;
  const clean = (text: string) => sanitizeCoachVisibleText(text, locale, "kai").replace(/\s+/g, " ").trim();
  return readTeamDecision({ summary: clean(decision.summary), priorities: decision.priorities.map(clean) });
}

/**
 * K-028: once this week's meeting is claimed, any failure before the meeting
 * messages are stored releases the claim, so the user can try again.
 */
export async function runCouncilTurn(params: {
  userId: string;
  userMessage?: string;
}): Promise<{
  messages: ChatMessageDTO[];
  awaitUser: boolean;
  decisionComplete: boolean;
}> {
  const claim: WeekClaim = {
    userId: params.userId,
    weekStart: teamMeetingWeekKey(),
    held: false,
    settled: false,
  };
  try {
    return await runCouncilTurnClaimed(params, claim);
  } catch (error) {
    if (claim.held && !claim.settled) {
      await releaseTeamMeetingWeek(claim.userId, claim.weekStart).catch(() => undefined);
    }
    throw error;
  }
}

async function runCouncilTurnClaimed(params: {
  userId: string;
  userMessage?: string;
}, claim: WeekClaim): Promise<{
  messages: ChatMessageDTO[];
  awaitUser: boolean;
  decisionComplete: boolean;
}> {
  await assertTeamChatUnlocked(params.userId);
  const admin = createAdminSupabaseClient();
  const weekStart = claim.weekStart;

  const history = await getTeamChatHistory(params.userId);
  const isOpening = !params.userMessage?.trim();
  // K-028: only this week's meeting counts; any old meeting used to block
  // every later week's opening.
  const weekStartMs = Date.parse(`${weekStart}T00:00:00Z`);
  const alreadyStarted = history.some(
    (m) =>
      m.messageType === "team_meeting" &&
      new Date(m.createdAt).getTime() >= weekStartMs,
  );

  let weekClaimed = false;
  if (isOpening) {
    if (alreadyStarted) {
      // Resume: if last payload awaits user, do not regenerate opening.
      const last = [...history].reverse().find((m) => m.sender === "coach");
      const awaitUser =
        last?.payload &&
        typeof last.payload === "object" &&
        (last.payload as { data?: { await_user?: boolean } }).data?.await_user ===
          true;
      return { messages: history, awaitUser: Boolean(awaitUser), decisionComplete: false };
    }
    weekClaimed = await claimTeamMeetingWeek(params.userId, weekStart);
    claim.held = weekClaimed;
    if (!weekClaimed) {
      throw new ApiError("CONFLICT", "The team meeting already took place this week.");
    }
  } else if (!alreadyStarted) {
    throw new ApiError(
      "VALIDATION_ERROR",
      "Start the team meeting first.",
    );
  }

  const [
    analytics,
    streak,
    profile,
    { data: settings },
    { data: equipment },
    teammate,
    safetyFacts,
    trainingHistory,
  ] =
    await Promise.all([
      getAnalyticsBundle(params.userId),
      getStreakStatus(params.userId),
      readSafetyProfile("council.profile", () =>
        admin
          .from("profiles")
          .select(
            "locale, gender, birth_date, experience_level, training_days_per_week, activity_level, dietary_preference, allergies, health_conditions, disliked_foods, height_cm, weight_kg, is_natural, country_code",
          )
          .eq("id", params.userId)
          .maybeSingle(),
      ),
      admin
        .from("user_settings")
        .select("primary_goal, unit_system")
        .eq("user_id", params.userId)
        .maybeSingle(),
      admin
        .from("profiles")
        .select("equipment_access")
        .eq("id", params.userId)
        .maybeSingle(),
      loadCrossCoachSnapshot(params.userId).catch(() => ""),
      loadSafetyFacts(admin, params.userId),
      readTrainingHistory(admin, params.userId),
    ]).catch(async (error: unknown) => {
      if (weekClaimed) await releaseTeamMeetingWeek(params.userId, weekStart);
      throw error;
    });

  // Allergies or injuries told in the team thread are kept for good too.
  if (params.userMessage?.trim()) {
    void persistSafetyFactsFromMessage(admin, {
      userId: params.userId,
      userMessage: sanitizeUserText(params.userMessage),
    });
  }

  const savedLocale = resolveLocale(profile?.locale);
  const locale = resolveActiveLocale({
    savedLocale,
    fallbackLocale: "en",
  });
  // K-008: a crisis message in the team thread gets the same fixed safety
  // reply as direct chat, before any model call or quota use.
  const highRisk = params.userMessage?.trim()
    ? classifyHighRiskMessage(params.userMessage)
    : null;
  if (highRisk) {
    const { error: userInsertError } = await admin.from("chat_messages").insert({
      user_id: params.userId,
      coach_id: "kai",
      thread_type: "team",
      sender: "user",
      message_type: "text",
      content: encryptMessageContent(sanitizeUserText(params.userMessage ?? "", 4000)),
      locale,
    });
    const { data: safetyRows, error: safetyError } = userInsertError
      ? { data: null, error: userInsertError }
      : await admin
          .from("chat_messages")
          .insert({
            user_id: params.userId,
            coach_id: "kai",
            thread_type: "team",
            sender: "coach",
            message_type: "team_meeting",
            content: encryptMessageContent(highRiskSafetyResponse(highRisk, locale)),
            payload: {
              schema_version: SCHEMA_VERSION,
              coach: "council",
              intent: "safety_redirect",
              data: { await_user: true, speaker: "kai", safety_escalated: true },
            } as unknown as Json,
            tokens_used: 0,
            locale,
          })
          .select(CHAT_MESSAGE_LIST_COLUMNS);
    if (safetyError) {
      if (weekClaimed) await releaseTeamMeetingWeek(params.userId, weekStart);
      throw new ApiError("INTERNAL_ERROR", "Could not save team messages.");
    }
    return {
      messages: decryptMessageRows(safetyRows).map(mapChatMessageRow),
      awaitUser: true,
      decisionComplete: false,
    };
  }

  // K-066: the user's name is not sent to the model provider.
  // Coaches address the user as "you".
  const userGender =
    profile?.gender === "male" || profile?.gender === "female"
      ? profile.gender
      : null;
  const profileFacts = councilProfileFacts({
    primaryGoal: typeof settings?.primary_goal === "string" ? settings.primary_goal : null,
    unitSystem: settings?.unit_system ?? null,
    profile: {
      experience_level: profile?.experience_level ?? null,
      training_days_per_week: profile?.training_days_per_week ?? null,
      activity_level: profile?.activity_level ?? null,
      height_cm: profile?.height_cm ?? null,
      weight_kg: profile?.weight_kg ?? null,
      dietary_preference: profile?.dietary_preference ?? null,
      disliked_foods: profile?.disliked_foods ?? null,
      allergies: decryptSafetyField(profile?.allergies ?? null, "profiles.allergies"),
    },
    healthConditions: decryptSafetyField(
      profile?.health_conditions ?? null,
      "profiles.health_conditions",
    ),
    equipmentAccess: equipment?.equipment_access ?? null,
    userGender,
    safetyFactLines: safetyFactLinesForPrompt(safetyFacts, params.userMessage ?? undefined),
    under18: isUnder18(profile?.birth_date ?? null),
    trainingHistory,
    isNatural: typeof profile?.is_natural === "boolean" ? profile.is_natural : null,
    countryCode: profile?.country_code ?? null,
  });
  const snapshot = weeklySnapshot({
    streak: streak.currentStreak,
    workouts: `${analytics.today.workoutsCompleted}/${analytics.today.workoutsTarget}`,
    water: analytics.today.waterLiters,
    calories: `${analytics.today.caloriesConsumed}/${analytics.today.calorieGoal}`,
    protein: analytics.today.proteinG,
    week: lastSevenDaysFacts(analytics),
    profile: profileFacts,
    teammate,
  });

  const recentCouncil = history
    .slice(-12)
    .map((m) => `${m.coachId ?? m.sender}: ${m.content ?? ""}`)
    .join("\n");

  const tokenReserve = TOKEN_BUDGET.teamChat;
  try {
    await reserveQuota({
      userId: params.userId,
      resource: "text_tokens",
      amount: tokenReserve,
    });
  } catch (error) {
    if (weekClaimed) await releaseTeamMeetingWeek(params.userId, weekStart);
    throw error;
  }

  // The user's first message of this week's meeting gets the whole team.
  const isFirstAnswer = !history.some(
    (m) => m.sender === "user" && new Date(m.createdAt).getTime() >= weekStartMs,
  );
  const [system, turnSystem] = buildCouncilSystem(
    isOpening ? "opening" : isFirstAnswer ? "review" : "continue",
    locale,
  );

  const userContent = [
    "Weekly snapshot (DATA):",
    wrapUntrustedInput("WEEKLY_SNAPSHOT", snapshot),
    recentCouncil
      ? `Recent council turns (DATA):\n${wrapUntrustedInput("COUNCIL_HISTORY", sanitizeUserText(recentCouncil, 3000))}`
      : "",
    params.userMessage
      ? `Current user message (DATA):\n${wrapUntrustedInput("USER_MESSAGE", sanitizeUserText(params.userMessage, 2000))}`
      : "No user message yet — produce the opening only.",
  ]
    .filter(Boolean)
    .join("\n\n");

  const messages: ChatTurn[] = [
    { role: "system", content: system },
    { role: "system", content: turnSystem },
    { role: "user", content: userContent },
  ];

  let content: string;
  let usageTokens = 0;
  let allowanceTokens = tokenReserve;
  try {
    const result = await ModelRouter.completeText(messages, {
      temperature: 0.7,
      maxTokens: TOKEN_BUDGET.teamChat,
      usageContext: { userId: params.userId, operation: "council_turn" },
    });
    content = result.content;
    usageTokens = result.usage?.total_tokens ?? tokenReserve;
    if (result.usage) allowanceTokens = allowanceTokensForUsage(result.usage);
  } catch (error) {
    await refundQuota({
      userId: params.userId,
      resource: "text_tokens",
      amount: tokenReserve,
    });
    // K-028: a provider failure must not use up this week's meeting.
    if (weekClaimed) await releaseTeamMeetingWeek(params.userId, weekStart);
    throw error;
  }

  const parsed = tryParseCouncilJson(content);
  const speakers: CouncilSpeaker[] = parsed?.speakers?.length
    ? parsed.speakers.slice(0, 4)
    : [{ coachId: "kai", text: sanitizeUserText(content, 500) }];
  const awaitUser = parsed ? parsed.awaitUser : isOpening;
  const decision = !isOpening && !awaitUser ? cleanDecision(parsed?.decision ?? null, locale) : null;
  const decisionComplete = decision !== null;

  // One clock for the whole turn, a millisecond apart, so the thread keeps its order.
  const turnStart = Date.now();
  const at = (step: number) => new Date(turnStart + step).toISOString();

  // Persist user message if any
  if (params.userMessage?.trim()) {
    await admin.from("chat_messages").insert({
      user_id: params.userId,
      coach_id: "kai",
      thread_type: "team",
      sender: "user",
      message_type: "text",
      content: encryptMessageContent(sanitizeUserText(params.userMessage, 4000)),
      locale,
      created_at: at(0),
    });
  }

  const rows = speakers.map((s, i) => {
    const isLast = i === speakers.length - 1;
    let visible = sanitizeCoachVisibleText(s.text, locale, s.coachId);
    if (isReplyLanguageMismatch(visible, locale) && !isUsableCoachReply(visible)) {
      visible = coachRetryLine(locale);
    }
    if (s.coachId === "alex") {
      visible = scrubAlexGenderedAddress({
        text: visible,
        locale,
        userGender,
      });
    }
    return {
      user_id: params.userId,
      coach_id: s.coachId,
      thread_type: "team" as const,
      sender: "coach" as const,
      message_type: "team_meeting" as const,
      content: encryptMessageContent(visible),
      payload: {
        schema_version: SCHEMA_VERSION,
        coach: "council",
        intent: "council_turn",
        data: { await_user: isLast ? awaitUser : false, speaker: s.coachId },
      } as unknown as Json,
      tokens_used: i === 0 ? usageTokens : 0,
      locale,
      created_at: at(i + 1),
    };
  });

  // The decision is a message of its own: its text is encrypted like any other,
  // while a payload would keep "ease off the squat, sore knee" readable.
  if (decision) {
    rows.push({
      ...rows[rows.length - 1]!,
      coach_id: "kai",
      content: encryptMessageContent(teamDecisionText(decision)),
      payload: {
        schema_version: SCHEMA_VERSION,
        coach: "council",
        intent: TEAM_DECISION_INTENT,
        data: { await_user: false, speaker: "kai" },
      },
      tokens_used: 0,
      created_at: at(rows.length + 1),
    });
  }

  const { data: inserted, error } = await admin
    .from("chat_messages")
    .insert(rows)
    .select(CHAT_MESSAGE_LIST_COLUMNS);

  if (error) {
    await refundQuota({
      userId: params.userId,
      resource: "text_tokens",
      amount: tokenReserve,
    });
    if (weekClaimed) await releaseTeamMeetingWeek(params.userId, weekStart);
    throw new ApiError("INTERNAL_ERROR", "Could not save team messages.");
  }
  claim.settled = true;

  if (decision) {
    await emitKaiosEventBestEffort({
      category: "council",
      type: "council_decision",
      userId: params.userId,
      payload: { decision, weekStart },
      at: new Date().toISOString(),
    });
  }

  // The allowance is charged by cost; tokens_used above stays the raw count.
  const extra = allowanceTokens - tokenReserve;
  if (extra > 0) {
    await settleQuota({
      userId: params.userId,
      resource: "text_tokens",
      amount: extra,
    });
  } else if (extra < 0) {
    await refundQuota({
      userId: params.userId,
      resource: "text_tokens",
      amount: -extra,
    });
  } else {
    await peekQuota({ userId: params.userId, resource: "text_tokens" });
  }

  return {
    messages: decryptMessageRows(inserted)
      .map(mapChatMessageRow)
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)),
    awaitUser,
    decisionComplete,
  };
}
