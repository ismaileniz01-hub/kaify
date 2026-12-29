import { after } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { ApiError } from "@/lib/api/errors";
import { logger } from "@/lib/logger";
import { ModelRouter } from "@/lib/ai/model-router";
import { resolveLocale } from "@/lib/i18n/dictionary";
import { buildReplyLanguageDirective } from "@/lib/i18n/reply-language-directive";
import { buildFitnessContextSummary } from "@/lib/ai/chat-context";
import { loadCrossCoachSnapshot } from "@/lib/kaios/context/coach-snapshot";
import { refundQuota } from "@/lib/ai/quota-guard";
import { AiError, toApiError } from "@/lib/ai/errors";
import { getCoachOrThrow } from "@/lib/services/coach.service";
import { getRecentMemories, persistUserMessageMemories } from "@/lib/services/memory.service";
import {
  ensureProgressSnapshots,
  extractCoachMemories,
  loadCoachMemories,
  loadProgressSnapshots,
  markFollowedUp,
} from "@/lib/services/coach-memory.service";
import {
  buildMemoryBlock,
  isMemoryCoach,
  recallArchive,
} from "@/lib/kaios/memory/coach-memory";
import { localTodayDate } from "@/lib/date-utils";
import {
  loadSafetyFacts,
  persistSafetyFactsFromMessage,
  safetyFactLinesForPrompt,
} from "@/lib/services/safety-facts.service";
import { TOKEN_BUDGET } from "@/lib/ai/budget";
import { allowanceTokensForUsage } from "@/lib/ai/cost";
import {
  orchestrateCoachChat,
  type OrchestrateResultMeta,
} from "@/lib/kaios/orchestrator";
import {
  prepareMemoriesForContext,
  extractUserMemoryFacts,
  sanitizeMemories,
} from "@/lib/kaios/memory";
import { resolveActiveLocale } from "@/lib/kaios/localization/resolve";
import { isReplyLanguageMismatch } from "@/lib/i18n/reply-language-guard";
import { resolveKaiFamiliarityStage } from "@/lib/kaios/kai/familiarity";
import { linkPendingConfirmationToMessage } from "@/lib/services/analytics-confirmation.service";
import { lastAssistantMessage } from "@/lib/kaios/context/short-turn";
import { outputBudgetForCoach, resolveIntent } from "@/lib/kaios/routing/intent";
import { isStreamCompletionSuspicious } from "@/lib/kaios/stream/unicode";
import { aiCopy } from "@/lib/ai/ai-copy";
import {
  classifyHighRiskMessage,
  highRiskSafetyResponse,
  type HighRiskCategory,
} from "@/lib/ai/high-risk-safety";
import {
  emitProductEvent,
  emitFirstActivation,
  productEventIdempotencyKey,
} from "@/lib/events/product";
import {
  detectInjectionSignals,
  sanitizeUserText,
  stripSpotlightScaffolding,
  wrapUntrustedInput,
} from "@/lib/ai/prompt-safety";
import { coachVisibleMessage } from "@/lib/kaios/envelope-text";
import {
  coachRetryLine,
  isSoftCoachFailure,
  isUsableCoachReply,
  looksLikeUnsafeCoachText,
  scrubAlexGenderedAddress,
  sanitizeCoachVisibleText,
} from "@/lib/kaios/coach-retry";
import type { SseChunk } from "@/lib/api/sse";
import type { Json } from "@/lib/types/database.types";
import { mapChatMessageRow, type ChatMessageDTO } from "@/lib/types/domain.types";
import { CHAT_MESSAGE_LIST_COLUMNS } from "@/lib/services/chat-message-columns";
import { decryptMessageRow, encryptMessageContent } from "@/lib/security/field-crypto";
import {
  INJECTION_SOFT_BLOCK_SCORE,
  persistAndDoneCoachRetry,
  getProfileLocaleAndSafety,
  getCoachingState,
  buildStateSummary,
  fetchRecentTurns,
  findCoachReplyTo,
  lookupExistingUserMessageId,
  asCoachId,
  compactTeamFacts,
  settleChatQuota,
  type StreamReplyParams,
} from "./chat-reply-context";
export { type StreamReplyParams, findCoachReplyTo } from "./chat-reply-context";

export type GetHistoryParams = {
  userId: string;
  coachId: string;
  limit?: number;
  before?: string;
};

export async function getHistory(
  params: GetHistoryParams,
): Promise<ChatMessageDTO[]> {
  // K-055: the caller's own messages, read under RLS (chat_messages_select_own).
  const supabase = await createServerSupabaseClient();

  let query = supabase
    .from("chat_messages")
    .select(CHAT_MESSAGE_LIST_COLUMNS)
    .eq("user_id", params.userId)
    .eq("coach_id", params.coachId)
    .eq("thread_type", "direct")
    .order("created_at", { ascending: false })
    .limit(params.limit ?? 30);

  if (params.before) {
    query = query.lt("created_at", params.before);
  }

  const { data, error } = await query;
  if (error) {
    logger.error("[chat.service] getHistory error", { error: error.message });
    throw new ApiError("INTERNAL_ERROR", aiCopy(undefined, "history_failed"));
  }

  return (data ?? []).slice().reverse().map((row) => {
    const dto = mapChatMessageRow(decryptMessageRow(row));
    return {
      ...dto,
      content: coachVisibleMessage(
        stripSpotlightScaffolding(dto.content ?? "", true),
      ),
    };
  });
}

async function* streamHighRiskSafetyReply(
  params: StreamReplyParams,
  category: HighRiskCategory,
): AsyncGenerator<SseChunk> {
  const admin = createAdminSupabaseClient();
  const locale = resolveLocale(params.explicitLocale ?? "en");
  const cleanMessage = sanitizeUserText(params.message);
  const content = highRiskSafetyResponse(category, locale);
  let userMessageId: string | null = null;

  try {
    await getCoachOrThrow(params.coachId);
    const { data: userMessage, error: userInsertError } = await admin
      .from("chat_messages")
      .insert({
        ...(params.clientMessageId ? { id: params.clientMessageId } : {}),
        user_id: params.userId,
        coach_id: params.coachId,
        thread_type: "direct",
        sender: "user",
        message_type: "text",
        content: encryptMessageContent(cleanMessage),
        locale,
        client_idempotency_key: params.clientIdempotencyKey ?? null,
      })
      .select("id")
      .single();
    if (userInsertError) {
      throw new ApiError(
        "INTERNAL_ERROR",
        aiCopy(locale, "message_not_saved"),
      );
    }
    userMessageId = userMessage.id;

    const { data: coachMessage, error: coachInsertError } = await admin
      .from("chat_messages")
      .insert({
        user_id: params.userId,
        coach_id: params.coachId,
        reply_to_message_id: userMessageId,
        thread_type: "direct",
        sender: "coach",
        message_type: "text",
        content: encryptMessageContent(content),
        payload: null,
        tokens_used: 0,
        locale,
      })
      .select("id")
      .single();
    if (coachInsertError) {
      throw new ApiError(
        "INTERNAL_ERROR",
        aiCopy(locale, "message_not_saved"),
      );
    }

    logger.warn("ai.high_risk_safety_routed", {
      userId: params.userId,
      coachId: params.coachId,
      category,
    });

    yield { event: "delta", data: { content } };
    yield {
      event: "done",
      data: {
        messageId: coachMessage.id,
        userMessageId,
        messageType: "text",
        payload: null,
        content,
        warning_trigger: category,
        safety_escalated: true,
      },
    };
  } finally {
    if ((params.tokensReserved ?? 0) > 0) {
      await refundQuota({
        userId: params.userId,
        resource: "text_tokens",
        amount: params.tokensReserved ?? 0,
      }).catch((error) => {
        logger.error("ai.high_risk_quota_refund_failed", {
          userId: params.userId,
          category,
          error: error instanceof Error ? error.message : "unknown",
        });
      });
    }
  }
}

/**
 * KAIOS production path: capsules + context compiler + single inference.
 * No structured-chat second model call.
 */
async function* streamKaiosCoachReply(
  params: StreamReplyParams,
): AsyncGenerator<SseChunk> {
  const admin = createAdminSupabaseClient();
  let quotaSettled = false;
  let assistantText = "";
  let locale = "en";
  let insertedUser: { id: string } | null = null;

  try {
    const coachId = asCoachId(params.coachId);
    if (!coachId) {
      throw new ApiError("VALIDATION_ERROR", aiCopy(locale, "invalid_coach"));
    }
    // K-047: the coach lookup joins the context reads below (one wave).
    const coachLookup = getCoachOrThrow(params.coachId);
    coachLookup.catch(() => {});

    const cleanMessage = sanitizeUserText(params.message);
    const injection = detectInjectionSignals(cleanMessage);
    if (injection.suspicious) {
      logger.warn("prompt injection signal", {
        userId: params.userId,
        coachId: params.coachId,
        score: injection.score,
        matched: injection.matched,
      });
      if (injection.score >= INJECTION_SOFT_BLOCK_SCORE) {
        throw new ApiError("FORBIDDEN", aiCopy(locale, "injection_blocked"));
      }
    }

    const [, profileMeta, state, memories, fitnessContext, crossCoachSnapshot, history, msgCountRow, safetyFacts, coachMemories, progressSnapshots] =
      await Promise.all([
        coachLookup,
        getProfileLocaleAndSafety(admin, params.userId),
        getCoachingState(admin, params.userId),
        getRecentMemories(params.userId, 24),
        buildFitnessContextSummary(params.userId).catch(() => ""),
        loadCrossCoachSnapshot(params.userId).catch(() => ""),
        fetchRecentTurns(admin, params.userId, params.coachId),
        admin
          .from("chat_messages")
          .select("id", { count: "exact", head: true })
          .eq("user_id", params.userId)
          .eq("coach_id", coachId)
          .eq("thread_type", "direct"),
        loadSafetyFacts(admin, params.userId),
        loadCoachMemories(admin, params.userId),
        loadProgressSnapshots(admin, params.userId),
      ]);

    const requestedLocale = params.explicitLocale
      ? resolveLocale(params.explicitLocale)
      : resolveLocale(profileMeta.savedLocale);
    locale = resolveActiveLocale({
      savedLocale: requestedLocale,
      fallbackLocale: "en",
    });
    if (params.explicitLocale && locale !== profileMeta.savedLocale) {
      await admin.from("profiles").update({ locale }).eq("id", params.userId);
    }

    // Every coach tunes its tone by how long this user has talked to it.
    const familiarityStage = resolveKaiFamiliarityStage({
      accountCreatedAt: profileMeta.createdAt,
      directMessageCount: msgCountRow.count ?? history.length,
    });

    const previousAssistant = lastAssistantMessage(history);
    const intent = resolveIntent({
      coach: coachId,
      message: cleanMessage,
      previousAssistantMessage: previousAssistant ?? undefined,
      hasRecentHistory: history.length > 0,
    });
    const extractedFacts = sanitizeMemories(
      extractUserMemoryFacts(cleanMessage).map((fact) => ({
        kind: "fact",
        source: "user_message",
        fact,
        text: `${fact.key}: ${fact.value}`,
      })),
    ).flatMap((item) => (item.fact ? [item.fact] : []));
    const storedMemory = prepareMemoriesForContext(memories, {
      coach: coachId,
      intent,
      userMessage: cleanMessage,
      limit: 8,
    })
      .map((m) => m.text)
      .filter((text): text is string => typeof text === "string" && text.length > 0);
    // Long-term memory (cards + weekly progress) for this coach: one stable
    // block, cached before the history. Older cards that did not fit come
    // back only when the message is about them.
    const longTerm = isMemoryCoach(coachId)
      ? buildMemoryBlock({
          coach: coachId,
          today: localTodayDate(profileMeta.timezone),
          memories: coachMemories,
          snapshots: progressSnapshots,
          under18: profileMeta.under18,
        })
      : { block: "", archive: [], askedFollowUps: [] as string[] };
    const recalled = recallArchive(longTerm.archive, cleanMessage);
    const claimedKeys = new Set(extractedFacts.map((f) => f.key));
    const memoryItems = [
      ...extractedFacts.map((f) => `${f.key}: ${f.value}`),
      ...recalled,
      ...storedMemory.filter((text) => {
        const key = text.split(":")[0]?.trim();
        return !key || !claimedKeys.has(key);
      }),
    ].slice(0, 8);

    const userState = buildStateSummary(state, fitnessContext, {
      safetyFactLines: safetyFactLinesForPrompt(safetyFacts, cleanMessage),
      allergies: profileMeta.allergies,
      familiarityStage,
      userGender: profileMeta.userGender,
      experienceLevel: profileMeta.experienceLevel,
      trainingDaysPerWeek: profileMeta.trainingDaysPerWeek,
      activityLevel: profileMeta.activityLevel,
      heightCm: profileMeta.heightCm,
      weightKg: profileMeta.weightKg,
      dietaryPreference: profileMeta.dietaryPreference,
      dislikedFoods: profileMeta.dislikedFoods,
      healthConditions: profileMeta.healthConditions,
      equipmentAccess: profileMeta.equipmentAccess,
      primaryGoal: profileMeta.primaryGoal,
      crossCoachSnapshot,
      under18: profileMeta.under18,
      trainingHistory: profileMeta.trainingHistory,
      isNatural: profileMeta.isNatural,
      countryCode: profileMeta.countryCode,
      bio: profileMeta.bio,
      unitSystem: profileMeta.unitSystem,
    });

    const { data: insertedUserRow, error: userInsertError } = await admin
      .from("chat_messages")
      .insert({
        ...(params.clientMessageId ? { id: params.clientMessageId } : {}),
        user_id: params.userId,
        coach_id: params.coachId,
        thread_type: "direct",
        sender: "user",
        message_type: "text",
        content: encryptMessageContent(cleanMessage),
        locale,
        client_idempotency_key: params.clientIdempotencyKey ?? null,
      })
      .select("id")
      .single();
    insertedUser = insertedUserRow;
    if (!userInsertError && insertedUser) {
      emitFirstActivation(
        "activation.first_chat_action_completed",
        params.userId,
        "chat",
      );
    }
    if (userInsertError) {
      if (userInsertError.code === "23505" && params.clientIdempotencyKey) {
        const existingUserId = await lookupExistingUserMessageId(admin, params);
        // K-027: replay only the reply to THIS message, never the newest
        // coach message (which may answer something else).
        const existingCoach = await findCoachReplyTo(admin, params, existingUserId);
        // No reply yet: answer now and link it to the stored message.
        if (existingUserId) insertedUser = { id: existingUserId };
        if (existingCoach?.content) {
          const replay = coachVisibleMessage(
            stripSpotlightScaffolding(existingCoach.content, true),
          );
          yield {
            event: "delta",
            data: { content: replay },
          };
          yield {
            event: "done",
            data: {
              messageId: existingCoach.id,
              userMessageId: existingUserId,
              messageType: existingCoach.message_type,
              payload: existingCoach.payload,
              warning_trigger: null,
              replayed: true,
              content: replay,
            },
          };
          return;
        }
      } else {
        logger.error("[chat.service] persist user message error", {
          error: userInsertError.message,
        });
        throw new ApiError("INTERNAL_ERROR", aiCopy(locale, "message_not_saved"));
      }
    }

    after(() =>
      persistUserMessageMemories({
        userId: params.userId,
        coachId: params.coachId,
        userMessage: cleanMessage,
        sourceMessageId: insertedUser?.id ?? null,
      }),
    );
    // Long-term memory: the previous session (20+ minutes old) becomes
    // cards, last week becomes a progress snapshot, and events Kai was told
    // to ask about are marked asked.
    after(async () => {
      await extractCoachMemories(admin, params.userId);
      await ensureProgressSnapshots(admin, params.userId, profileMeta.timezone);
      await markFollowedUp(admin, longTerm.askedFollowUps);
    });
    // Allergies, injuries and health limits are stored for good (not the
    // 90-day keyed memory above).
    after(() =>
      persistSafetyFactsFromMessage(admin, {
        userId: params.userId,
        userMessage: cleanMessage,
        sourceMessageId: insertedUser?.id ?? null,
      }),
    );

    const out: { meta?: OrchestrateResultMeta } = {};
    // K-046: the orchestrator's visible deltas (canary- and envelope-checked)
    // go to the client as they arrive. The reply is still sanitized and, if
    // needed, repaired below; done.content carries that final text and the
    // client shows it in place of the streamed one. Forwarding stops for good
    // once the text so far looks unsafe.
    let streamedToClient = false;
    let streamHeld = false;
    for await (const chunk of orchestrateCoachChat(
      {
        userId: params.userId,
        coachId,
        message: cleanMessage,
        locale,
        userState,
        memoryBlock: longTerm.block || undefined,
        clock: {
          now: new Date(),
          timezone: profileMeta.timezone,
          lastMessageAt: history.at(-1)?.at ?? null,
        },
        memoryItems,
        teamFacts: compactTeamFacts(crossCoachSnapshot),
        conversationTurns: history,
        signal: params.signal,
      },
      out,
    )) {
      if (chunk.event === "delta") {
        const content =
          typeof chunk.data === "object" &&
          chunk.data &&
          "content" in chunk.data
            ? String((chunk.data as { content: string }).content)
            : "";
        assistantText += content;
        if (content && !streamHeld) {
          if (looksLikeUnsafeCoachText(assistantText)) {
            streamHeld = true;
          } else {
            streamedToClient = true;
            yield { event: "delta", data: { content } };
          }
        }
      }
      if (chunk.event === "error") {
        const data =
          chunk.data && typeof chunk.data === "object"
            ? (chunk.data as { code?: string; details?: unknown })
            : {};
        const code = typeof data.code === "string" ? data.code : "INTERNAL_ERROR";
        if (isSoftCoachFailure(code, data.details)) {
          assistantText = coachRetryLine(locale);
          yield await persistAndDoneCoachRetry({
            userId: params.userId,
            coachId: params.coachId,
            locale,
            replyToMessageId: insertedUser?.id ?? null,
          });
          return;
        }
        yield chunk;
        return;
      }
    }

    const meta = out.meta;
    if (meta?.aborted || params.signal?.aborted) {
      return;
    }
    if (!meta) {
      throw new ApiError("INTERNAL_ERROR", aiCopy(locale, "chat_failed"));
    }
    assistantText = sanitizeCoachVisibleText(
      meta.assistantText || assistantText,
      locale,
      params.coachId,
    );
    const suspiciousCompletion = isStreamCompletionSuspicious({
      text: assistantText,
      aborted: false,
      sawDelta: true,
      finishReason: meta.finishReason,
    });
    const languageMismatch = isReplyLanguageMismatch(assistantText, locale);
    let totalTokens = meta.usageTokens;
    let allowanceTokens = meta.allowanceTokens ?? meta.usageTokens;
    let correctionCalls = 0;
    if (suspiciousCompletion || languageMismatch) {
      const originalReply = assistantText;
      logger.warn("[chat.service] repairing coach reply before display", {
        userId: params.userId,
        coachId: params.coachId,
        finishReason: meta.finishReason,
        languageMismatch,
        length: assistantText.length,
      });
      try {
        const correction = await ModelRouter.completeText(
          [
            {
              role: "system",
              content: [
                buildReplyLanguageDirective(resolveLocale(locale)),
                suspiciousCompletion
                  ? "The supplied coach reply was cut off. Rewrite it as one complete, concise reply. Preserve established facts, numbers, safety meaning, and coach voice. Do not mention truncation."
                  : "Rewrite the supplied coach reply faithfully in the mandatory language. Preserve facts, numbers, safety meaning, and coach voice.",
                "Return only the corrected coach reply.",
              ].join("\n\n"),
            },
            {
              role: "user",
              content: wrapUntrustedInput("COACH_REPLY_TO_REPAIR", assistantText),
            },
          ],
          {
            temperature: 0.2,
            maxTokens: Math.max(
              TOKEN_BUDGET.chatReply,
              outputBudgetForCoach(coachId, meta.intent, cleanMessage, {
                needsContinuation: suspiciousCompletion,
              }),
            ),
            signal: params.signal,
            usageContext: {
              userId: params.userId,
              operation: "kaios_chat_structured",
            },
          },
        );
        correctionCalls = 1;
        totalTokens += correction.usage?.total_tokens ?? 0;
        allowanceTokens += allowanceTokensForUsage(correction.usage);
        assistantText = sanitizeCoachVisibleText(
          correction.content,
          locale,
          params.coachId,
        );
        if (params.coachId === "alex") {
          assistantText = scrubAlexGenderedAddress({
            text: assistantText,
            locale,
            userGender: profileMeta.userGender,
          });
        }
      } catch (error) {
        logger.warn("[chat.service] coach reply repair failed; keeping original", {
          error: error instanceof Error ? error.message : "unknown",
        });
        assistantText = originalReply;
      }
      const repairedStillBroken =
        isStreamCompletionSuspicious({
          text: assistantText,
          aborted: false,
          sawDelta: true,
          finishReason: null,
        }) || isReplyLanguageMismatch(assistantText, locale);
      if (repairedStillBroken && isUsableCoachReply(originalReply)) {
        assistantText = originalReply;
      } else if (repairedStillBroken && !isUsableCoachReply(assistantText)) {
        yield await persistAndDoneCoachRetry({
          userId: params.userId,
          coachId: params.coachId,
          locale,
          replyToMessageId: insertedUser?.id ?? null,
        });
        return;
      }
    }

    logger.info("kaios chat telemetry", {
      userId: params.userId,
      coachId: params.coachId,
      intent: meta.intent,
      modelCallCount: meta.modelCallCount + correctionCalls,
      estimatedInputTokens: meta.telemetry.estimatedInputTokens,
      usageTokens: totalTokens,
      finishReason: meta.finishReason,
      outputBudget:
        meta.maxTokens ?? outputBudgetForCoach(coachId, meta.intent, cleanMessage),
      outputChars: assistantText.length,
      correctionCalls,
    });

    const { data: inserted, error: insertError } = await admin
      .from("chat_messages")
      .insert({
        user_id: params.userId,
        coach_id: params.coachId,
        reply_to_message_id: insertedUser?.id ?? null,
        thread_type: "direct",
        sender: "coach",
        message_type: meta.messageType,
        content: encryptMessageContent(assistantText),
        payload: (meta.payload ?? null) as Json | null,
        tokens_used: totalTokens,
        locale,
      })
      .select("id")
      .single();

    if (insertError) {
      logger.error("[chat.service] persist reply error", {
        error: insertError.message,
      });
      throw new ApiError("INTERNAL_ERROR", aiCopy(locale, "reply_not_saved"));
    }

    if (!streamedToClient) {
      yield {
        event: "delta",
        data: { content: assistantText },
      };
    }

    if (inserted?.id && meta.confirmation?.pendingId) {
      await linkPendingConfirmationToMessage({
        userId: params.userId,
        pendingId: meta.confirmation.pendingId,
        messageId: inserted.id,
      }).catch((err) => {
        logger.warn("[chat.service] link pending confirmation failed", {
          error: err instanceof Error ? err.message : String(err),
        });
      });
    }

    const usage = await settleChatQuota({
      userId: params.userId,
      tokensReserved: params.tokensReserved ?? 0,
      totalTokens: allowanceTokens,
      locale,
    });
    quotaSettled = true;

    yield {
      event: "done",
      data: {
        messageId: inserted?.id ?? null,
        userMessageId: insertedUser?.id ?? null,
        messageType: meta.messageType,
        payload: meta.payload,
        await_user: meta.awaitUser ?? false,
        content: assistantText,
        // Cards this message answered by text, so the open card stops asking.
        ...(meta.resolvedConfirmations?.length
          ? { resolvedConfirmations: meta.resolvedConfirmations }
          : {}),
        warning_trigger: usage.warning_trigger,
        usage: {
          used: usage.used,
          limit: usage.limit,
          remaining: usage.remaining,
          percent: usage.percent,
        },
      },
    };

    if (
      inserted?.id &&
      meta.payload != null &&
      (meta.messageType !== "text" || meta.confirmation)
    ) {
      yield {
        event: "card",
        data: {
          messageId: inserted.id,
          messageType: meta.messageType,
          payload: meta.payload,
        },
      };
    }
  } catch (error) {
    if (!quotaSettled && (params.tokensReserved ?? 0) > 0 && !assistantText) {
      try {
        await refundQuota({
          userId: params.userId,
          resource: "text_tokens",
          amount: params.tokensReserved ?? 0,
        });
        quotaSettled = true;
      } catch (refundError) {
        logger.error("[chat.service] kaios quota refund error", {
          error:
            refundError instanceof Error ? refundError.message : "unknown",
        });
      }
    }
    const apiError =
      error instanceof ApiError
        ? error
        : error instanceof AiError
          ? toApiError(error, locale)
          : new ApiError("INTERNAL_ERROR", aiCopy(locale, "chat_failed"));
    if (isSoftCoachFailure(apiError.code, apiError.details)) {
      assistantText = coachRetryLine(locale);
      yield await persistAndDoneCoachRetry({
        userId: params.userId,
        coachId: params.coachId,
        locale,
        replyToMessageId: insertedUser?.id ?? null,
      });
      return;
    }
    yield {
      event: "error",
      data: {
        code: apiError.code,
        message: apiError.message,
        ...(apiError.details !== undefined ? { details: apiError.details } : {}),
      },
    };
  } finally {
    const reserved = params.tokensReserved ?? 0;
    if (!quotaSettled && reserved > 0 && !assistantText) {
      await refundQuota({
        userId: params.userId,
        resource: "text_tokens",
        amount: reserved,
      }).catch((refundError) => {
        logger.error("[chat.service] kaios quota refund on abort", {
          error: refundError instanceof Error ? refundError.message : "unknown",
        });
      });
    }
  }
}

/**
 * One coach reply pipeline (K-052): high-risk messages get the fixed safety
 * reply; everything else runs the KAIOS path. The legacy pipeline and its
 * KAIOS_RUNTIME=false switch were removed; roll back by redeploying an older
 * build instead.
 */
export async function* streamCoachReply(
  params: StreamReplyParams,
): AsyncGenerator<SseChunk> {
  const highRiskCategory = classifyHighRiskMessage(params.message);
  if (highRiskCategory) {
    emitProductEvent({
      name: "scan.ai_safety_escalated",
      userId: params.userId,
      properties: { category: highRiskCategory },
      idempotencyKey: productEventIdempotencyKey([
        "scan.ai_safety_escalated",
        params.userId,
        highRiskCategory,
      ]),
    });
    yield* streamHighRiskSafetyReply(params, highRiskCategory);
    return;
  }

  yield* streamKaiosCoachReply(params);
}
