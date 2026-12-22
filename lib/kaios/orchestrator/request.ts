/**
 * KAIOS request orchestrator — single conversational inference for normal turns.
 *
 * Streaming protocol (plan §4):
 * - needs_structure=false → model stream → SSE delta* → done envelope
 * - needs_structure=true  → model stream (JSON held) → live `message`
 *   field deltas → done (+ card from the same envelope)
 *
 * Never calls structured-chat second LLM.
 */

import { ModelRouter } from "@/lib/ai/model-router";
import { STRUCTURED_THINKING_TOKENS } from "@/lib/ai/claude.client";
import { extractJsonObject } from "@/lib/ai/extract-json";
import {
  ensureStructuredPlanVisible,
  parseWorkoutDaysFromSpeech,
  workoutDayHasLifts,
} from "@/lib/kaios/plan-speech";
import {
  containsCanary,
  scrubModelOutput,
  visibleStreamDelta,
} from "@/lib/ai/prompt-safety";
import {
  coachVisibleMessage,
  looksLikeJsonStreamPrefix,
  partialJsonStringField,
} from "@/lib/kaios/envelope-text";
import type { ChatTurn, TokenUsage } from "@/lib/ai/types";
import { lastAssistantMessage } from "@/lib/kaios/context/short-turn";
import { buildRuntimeContext } from "@/lib/kaios/context/builder";
import { compilePrompt } from "@/lib/kaios/compiler/prompt";
import type { TurnClock } from "@/lib/kaios/compiler/turn-moment";
import { allowanceTokensForUsage } from "@/lib/ai/cost";
import {
  needsStructuredOutput,
  previousOffersMealSave,
  resolveIntent,
  type CoachId,
  type Intent,
} from "@/lib/kaios/routing/intent";
import {
  SCHEMA_VERSION,
  parseBaseEnvelope,
  type BaseEnvelope,
} from "@/lib/kaios/schemas/envelope";
import {
  createTokenTelemetryRecord,
  withProviderUsage,
} from "@/lib/kaios/telemetry/tokens";
import {
  dispatchPostModelTools,
  maybeQueueMayaFoodLogConfirmation,
  prefetchToolKnowledge,
  resolveEquipmentPreference,
} from "@/lib/kaios/tools/dispatch";
import { maybeQueueCoachLogConfirmation } from "@/lib/kaios/analytics/chat-log";
import {
  answerOpenCardFromChat,
  type ChatCardAnswer,
  closeReofferedCard,
  truthsFromChatYes,
} from "@/lib/kaios/analytics/chat-answer";
import {
  hideCoachLogMarkers,
  parseCoachLogMarker,
  stripCoachLogMarkers,
  type CoachLogSignal,
} from "@/lib/kaios/analytics/log-marker";
import { confirmLatestPendingAnalytics } from "@/lib/services/analytics-confirmation.service";
import type { ChatConfirmationPayload } from "@/lib/analytics/confirmation-payload";
import { ensureMayaMealWaterReminder } from "@/lib/kaios/maya/meal-water";
import { relabelMayaMacroLabels } from "@/lib/kaios/maya/macro-labels";
import { ensureAlexWeeklyCardio } from "@/lib/kaios/alex/weekly-cardio";
import { attachSpokenRichCard } from "@/lib/kaios/cards/spoken-card";
import { ensureMayaMealSaveAsk } from "@/lib/kaios/maya/meal-save-ask";
import { ensureMayaAlexHandoff } from "@/lib/kaios/maya/alex-handoff";
import { ensureMayaAnalyticsSavedAck } from "@/lib/kaios/maya/analytics-ack";
import {
  coachRetryLine,
  isCoachRetryLine,
  isUsableCoachReply,
  scrubAlexGenderedAddress,
  scrubKaiEarlyBuddyWords,
  sanitizeCoachVisibleText,
} from "@/lib/kaios/coach-retry";
import {
  actionTruthHintForPrompt,
  enforceActionTruthOnPayload,
  scrubFalseSuccessClaims,
  type ActionTruthRecord,
} from "@/lib/kaios/tools/action-truth";
import { logger } from "@/lib/logger";
import type { SseChunk } from "@/lib/api/sse";
import type { MessageType } from "@/lib/types/database.types";

export type OrchestrateChatInput = {
  userId: string;
  coachId: CoachId;
  message: string;
  locale: string;
  userState?: string;
  /** Long-term memory block (coach-memory.ts), cached before the history. */
  memoryBlock?: string;
  /** Their local time and when this thread last had a message. */
  clock?: TurnClock;
  memoryItems?: string[];
  teamFacts?: string[];
  knowledge?: string[];
  conversationTurns?: ChatTurn[];
  hasImage?: boolean;
  signal?: AbortSignal;
  /**
   * Coach eval: run the model and every read, but write nothing for the
   * (synthetic) user — no analytics cards, no answers to open cards.
   */
  dryRun?: boolean;
};

export type OrchestrateResultMeta = {
  intent: Intent;
  envelope: BaseEnvelope;
  messageType: MessageType;
  payload: Record<string, unknown> | null;
  usageTokens: number;
  /** Chat allowance this turn used (cost-weighted; see allowanceTokensForUsage). */
  allowanceTokens?: number;
  modelCallCount: number;
  telemetry: ReturnType<typeof createTokenTelemetryRecord>;
  awaitUser?: boolean;
  assistantText: string;
  maxTokens?: number;
  aborted?: boolean;
  /** Provider finish_reason when streaming (e.g. length = truncated at max_tokens). */
  finishReason?: string | null;
  actionTruth?: ActionTruthRecord[];
  /** Pending Maya meal confirmation for chat.service UI wiring. */
  confirmation?: { pendingId: string; summary: string };
  /** Cards this message answered (typed yes/no), so the open card stops asking. */
  resolvedConfirmations?: Array<{ pendingId: string; status: "confirmed" | "rejected" }>;
};

function messageTypeForIntent(
  intent: Intent,
  envelope: BaseEnvelope,
): MessageType {
  const uiType =
    envelope.ui && typeof envelope.ui === "object"
      ? (envelope.ui as { cardType?: string }).cardType
      : undefined;
  if (uiType === "workout_plan") return "workout_plan";
  if (uiType === "meal_plan") return "meal_plan";
  if (uiType === "daily_summary") return "daily_summary";
  if (uiType === "score" || intent === "physique_analysis") return "score";
  if (uiType === "analysis" || intent === "meal_analysis") return "analysis";
  return "text";
}

function payloadFromEnvelope(envelope: BaseEnvelope): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    schema_version: envelope.schema_version,
    coach: envelope.coach,
    intent: envelope.intent,
  };
  if (envelope.data !== undefined) payload.data = envelope.data;
  if (envelope.actions !== undefined) payload.actions = envelope.actions;
  if (envelope.ui !== undefined) payload.ui = envelope.ui;
  if (envelope.meta !== undefined) payload.meta = envelope.meta;
  return payload;
}

function tryParseJsonObject(text: string): unknown | null {
  const extracted = extractJsonObject(text);
  return extracted.ok ? extracted.value : null;
}

function casualEnvelope(
  coach: CoachId,
  message: string,
  intent: Intent,
): BaseEnvelope {
  return {
    schema_version: SCHEMA_VERSION,
    coach,
    message,
    intent,
  };
}

function hasWorkoutPlanUi(envelope: BaseEnvelope): boolean {
  if (!envelope.ui || typeof envelope.ui !== "object" || Array.isArray(envelope.ui)) {
    return false;
  }
  const ui = envelope.ui as Record<string, unknown>;
  return (
    ui.cardType === "workout_plan" &&
    Array.isArray(ui.days) &&
    ui.days.some(workoutDayHasLifts)
  );
}

function coerceWorkoutPlanEnvelope(
  coach: CoachId,
  text: string,
): BaseEnvelope | null {
  const parsed = parseWorkoutDaysFromSpeech(text);
  const validDays = parsed.filter((day) => (day.exercises?.length ?? 0) > 0);
  if (validDays.length === 0) return null;

  return {
    schema_version: SCHEMA_VERSION,
    coach,
    intent: "programming",
    message: text.trim(),
    data: {
      status: "proposed",
    },
    ui: {
      cardType: "workout_plan",
      days: validDays.map((day) => ({
        dayKey: day.dayKey || day.day || "",
        focusKey: day.focus || day.focusKey || "",
        exercises: (day.exercises ?? []).map((ex) => ({
          name: ex.name ?? "",
          sets: typeof ex.sets === "number" ? ex.sets : Number(ex.sets) || ex.sets,
          reps: String(ex.reps ?? ""),
          notes: ex.notes,
        })),
      })),
    },
  };
}

function structuredSystemHint(intent: Intent): string {
  return [
    "Return ONLY valid JSON matching the Kaify envelope:",
    '{ "schema_version":"' +
      SCHEMA_VERSION +
      '", "coach":"<id>", "message":"<user-facing>", "intent":"' +
      intent +
      '", "data":{}, "ui":{}, "actions":[] }',
    "Omit unused fields. message is localized natural coach speech.",
    intent === "programming"
      ? 'For weekly training plans, ui.cardType MUST be "workout_plan" and ui.days MUST list every training day with lifts, sets, and reps. The spoken message MUST also list those days and lifts (name + sets x reps) so the user can read the program without the card. After the list, add short form cues — never replace the schedule with cues-only. If they ask to write the days, write them. Layout of the list: a heading line per day with the full weekday name and its focus, then one "• lift 3x10" line per lift, a blank line between days; never several days in one paragraph. If USER_CONTEXT primary_goal is lose_weight or recomposition, put exactly 2 cardio sessions in the week (HIIT or steady, the user picks; not the day before a leg day) and say the daily step goal.'
      : "The spoken message must still contain the user-facing plan (meals, numbers, days). data/ui is a card extra, never a substitute for the message.",
    "No generic closing. Answer directly.",
    actionTruthHintForPrompt(),
    intent === "tool_action"
      ? 'For tool requests use actions:[{ "type":"<allowlistedTool>", "payload":{...} }]. Never invent tool success in message.'
      : intent === "programming"
        ? 'Program changes are PROPOSED only. data.status must be "proposed". Never claim applied, and never write "proposed", "draft" or any status word in message. Use only exercise_ids present in DATA/library candidates.'
        : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * Streams SSE deltas and writes completion metadata into `out.meta`.
 */
export async function* orchestrateCoachChat(
  input: OrchestrateChatInput,
  out: { meta?: OrchestrateResultMeta },
): AsyncGenerator<SseChunk> {
  const previousAssistant =
    lastAssistantMessage(input.conversationTurns) ?? undefined;
  const intent = resolveIntent({
    coach: input.coachId,
    message: input.message,
    hasImage: input.hasImage,
    previousAssistantMessage: previousAssistant,
    hasRecentHistory: (input.conversationTurns?.length ?? 0) > 0,
  });

  // Bounded read prefetch (0–1) before model — never writes.
  const prefetch = await prefetchToolKnowledge({
    userId: input.userId,
    coach: input.coachId,
    intent,
    message: input.message,
    userState: input.userState,
    memoryItems: input.memoryItems,
  });
  const knowledge = [
    ...(input.knowledge ?? []),
    ...prefetch.knowledgeLines,
  ];

  const ctx = buildRuntimeContext({
    coach: input.coachId,
    message: input.message,
    locale: input.locale,
    userState: input.userState,
    memoryBlock: input.memoryBlock,
    clock: input.clock,
    memoryItems: input.memoryItems,
    teamFacts: input.teamFacts,
    knowledge: knowledge.length ? knowledge : undefined,
    conversationTurns: input.conversationTurns,
    hasImage: input.hasImage,
    intent,
  });

  const compiled = compilePrompt(ctx);
  // Inject action-truth reminder into system for casual path too.
  if (compiled.messages[0]?.role === "system") {
    compiled.messages[0] = {
      role: "system",
      content: `${compiled.messages[0].content}\n\n${actionTruthHintForPrompt()}`,
    };
  }
  const startedAt = Date.now();
  let telemetry = createTokenTelemetryRecord({
    coach: input.coachId,
    intent,
    tier: ctx.tier,
    breakdown: compiled.breakdown,
    maxOutputTokens: ctx.maxTokens,
  });

  const temperature = input.coachId === "kai" ? 0.85 : 0.7;
  let modelCallCount = 0;
  let usageTokens = 0;
  let providerUsage: TokenUsage | null = null;
  let assistantText = "";
  let streamFinishReason: string | null = null;
  let holdJsonStream = false;
  let streamedVisible = "";
  let envelope: BaseEnvelope;
  let awaitUser = false;
  let actionTruth: ActionTruthRecord[] = [...prefetch.truths];
  let confirmation: ChatConfirmationPayload | undefined;
  let appliedExistingConfirmation = false;
  /** Hidden end-of-reply marker: the model saw a finished workout, water or meal. */
  let logSignal: CoachLogSignal | null = null;

  if (!needsStructuredOutput(intent)) {
    modelCallCount = 1;
    if (input.signal?.aborted) {
      out.meta = {
        intent,
        envelope: casualEnvelope(input.coachId, "", intent),
        messageType: "text",
        payload: null,
        usageTokens: 0,
        modelCallCount,
        telemetry: withProviderUsage(telemetry, null, {
          modelCallCount,
          latencyMs: Date.now() - startedAt,
        }),
        assistantText: "",
        aborted: true,
      };
      return;
    }
    for await (const event of ModelRouter.streamText(compiled.messages, {
      temperature,
      maxTokens: ctx.maxTokens,
      signal: input.signal,
      usageContext: {
        // Eval runs have no account: keep their usage out of the ledger.
        userId: input.dryRun ? null : input.userId,
        operation: "kaios_chat_stream",
      },
    })) {
      if (input.signal?.aborted) {
        out.meta = {
          intent,
          envelope: casualEnvelope(input.coachId, "", intent),
          messageType: "text",
          payload: null,
          usageTokens: 0,
          modelCallCount,
          telemetry: withProviderUsage(telemetry, null, {
            modelCallCount,
            latencyMs: Date.now() - startedAt,
          }),
          assistantText: "",
          aborted: true,
        };
        return;
      }
      if (event.type === "delta") {
        const previous = assistantText;
        const next = assistantText + event.content;
        if (containsCanary(next, compiled.canary)) {
          logger.error("kaios: canary leak blocked", {
            userId: input.userId,
            coachId: input.coachId,
          });
          assistantText = coachRetryLine(input.locale);
          break;
        }
        assistantText = next;
        if (looksLikeJsonStreamPrefix(next)) {
          holdJsonStream = true;
          const extractedRaw = partialJsonStringField(next, "message");
          const extracted = extractedRaw ? hideCoachLogMarkers(extractedRaw) : extractedRaw;
          if (extracted && extracted.length > streamedVisible.length) {
            yield {
              event: "delta",
              data: { content: extracted.slice(streamedVisible.length) },
            };
            streamedVisible = extracted;
          }
          continue;
        }
        const visible = visibleStreamDelta(
          hideCoachLogMarkers(previous),
          hideCoachLogMarkers(next),
        );
        if (visible) {
          yield { event: "delta", data: { content: visible } };
          streamedVisible += visible;
        }
      } else if (event.type === "done") {
        providerUsage = event.usage;
        usageTokens = event.usage?.total_tokens ?? 0;
        if (event.finishReason) streamFinishReason = event.finishReason;
      }
    }
    assistantText = coachVisibleMessage(
      scrubModelOutput(assistantText, compiled.canary),
    );
    logSignal = parseCoachLogMarker(assistantText);
    assistantText = stripCoachLogMarkers(assistantText);
    if (holdJsonStream && assistantText.length > streamedVisible.length) {
      const rest = assistantText.slice(streamedVisible.length);
      const chunkSize = 48;
      for (let i = 0; i < rest.length; i += chunkSize) {
        yield {
          event: "delta",
          data: { content: rest.slice(i, i + chunkSize) },
        };
      }
    }
    envelope = casualEnvelope(input.coachId, assistantText, intent);
  } else {
    modelCallCount = 1;
    // After the user's message, with the per-turn context: the cached prefix
    // and history stay the same as on a casual turn.
    const messages: ChatTurn[] = [
      ...compiled.messages,
      {
        role: "system",
        content: structuredSystemHint(intent),
      },
    ];

    if (input.signal?.aborted) {
      out.meta = {
        intent,
        envelope: casualEnvelope(input.coachId, "", intent),
        messageType: "text",
        payload: null,
        usageTokens: 0,
        modelCallCount,
        telemetry: withProviderUsage(telemetry, null, {
          modelCallCount,
          latencyMs: Date.now() - startedAt,
        }),
        assistantText: "",
        aborted: true,
      };
      return;
    }

    for await (const event of ModelRouter.streamText(messages, {
      temperature: Math.min(temperature, 0.5),
      maxTokens: ctx.maxTokens,
      thinkingTokens: STRUCTURED_THINKING_TOKENS,
      signal: input.signal,
      usageContext: {
        // Eval runs have no account: keep their usage out of the ledger.
        userId: input.dryRun ? null : input.userId,
        operation: "kaios_chat_structured",
      },
    })) {
      if (input.signal?.aborted) {
        out.meta = {
          intent,
          envelope: casualEnvelope(input.coachId, "", intent),
          messageType: "text",
          payload: null,
          usageTokens: 0,
          modelCallCount,
          telemetry: withProviderUsage(telemetry, null, {
            modelCallCount,
            latencyMs: Date.now() - startedAt,
          }),
          assistantText: "",
          aborted: true,
        };
        return;
      }
      if (event.type === "delta") {
        const next = assistantText + event.content;
        if (containsCanary(next, compiled.canary)) {
          logger.error("kaios: canary leak blocked", {
            userId: input.userId,
            coachId: input.coachId,
          });
          assistantText = coachRetryLine(input.locale);
          break;
        }
        assistantText = next;
        const extractedRaw = partialJsonStringField(next, "message");
        const extracted = extractedRaw ? hideCoachLogMarkers(extractedRaw) : extractedRaw;
        if (extracted && extracted.length > streamedVisible.length) {
          yield {
            event: "delta",
            data: { content: extracted.slice(streamedVisible.length) },
          };
          streamedVisible = extracted;
        }
      } else if (event.type === "done") {
        providerUsage = event.usage;
        usageTokens = event.usage?.total_tokens ?? 0;
        if (event.finishReason) streamFinishReason = event.finishReason;
      }
    }

    const scrubbed = scrubModelOutput(assistantText, compiled.canary);
    const parsed = tryParseJsonObject(scrubbed);
    const envelopeResult = parsed ? parseBaseEnvelope(parsed) : null;

    if (envelopeResult?.ok) {
      envelope = envelopeResult.data;
      if (intent === "programming" && !hasWorkoutPlanUi(envelope)) {
        const coerced = coerceWorkoutPlanEnvelope(input.coachId, envelope.message);
        if (coerced) envelope = coerced;
      }
      assistantText = envelope.message;
    } else {
      assistantText = coachVisibleMessage(scrubbed);
      if (!assistantText.trim() && streamedVisible.trim()) {
        assistantText = streamedVisible.trim();
      }
      const coerced =
        intent === "programming"
          ? coerceWorkoutPlanEnvelope(input.coachId, assistantText)
          : null;
      envelope = coerced ?? casualEnvelope(input.coachId, assistantText, intent);
      if (coerced) {
        assistantText = envelope.message;
      } else {
        logger.warn("kaios: structured parse failed; text fallback", {
          coachId: input.coachId,
          intent,
        });
      }
    }

    logSignal = parseCoachLogMarker(assistantText);
    assistantText = stripCoachLogMarkers(assistantText);
    if (typeof envelope.message === "string") {
      envelope = { ...envelope, message: stripCoachLogMarkers(envelope.message) };
    }

    if (assistantText.length > streamedVisible.length) {
      const rest = assistantText.slice(streamedVisible.length);
      const chunkSize = 48;
      for (let i = 0; i < rest.length; i += chunkSize) {
        yield {
          event: "delta",
          data: { content: rest.slice(i, i + chunkSize) },
        };
      }
    }

    const data = envelope.data as { await_user?: boolean } | undefined;
    awaitUser = Boolean(data?.await_user);
  }

  // Bounded post-model tool/validate (max 1) — server-owned userId.
  const post = await dispatchPostModelTools({
    userId: input.userId,
    coach: input.coachId,
    intent,
    envelope,
    expectedEquipment: resolveEquipmentPreference({
      userState: input.userState,
      memoryItems: input.memoryItems,
    }),
  });
  actionTruth = [...actionTruth, ...post.truths];

  // A typed answer to the coach's open card ("evet", "hayır", or the coach's
  // own ⟦log:yes⟧ / ⟦log:no⟧) answers THAT card before any new card opens.
  const answer: ChatCardAnswer = input.dryRun
    ? { chatAnswer: null, resolved: [], applied: false, answeredAlready: false, truths: [] }
    : await answerOpenCardFromChat({
        userId: input.userId,
        coachId: input.coachId,
        message: input.message,
        logSignal,
      });
  const chatAnswer = answer.chatAnswer;
  const resolvedConfirmations = answer.resolved;
  const answeredAlready = answer.answeredAlready;
  if (answer.applied) appliedExistingConfirmation = true;
  actionTruth = [...actionTruth, ...answer.truths];
  if (post.confirmation) {
    if (resolvedConfirmations.length > 0) {
      actionTruth = await closeReofferedCard(
        input.userId,
        post.confirmation.pendingId,
        resolvedConfirmations,
        actionTruth,
      );
    } else {
      confirmation = post.confirmation;
    }
  }

  if (
    !input.dryRun &&
    !confirmation &&
    !appliedExistingConfirmation &&
    !answeredAlready &&
    assistantText.trim().length > 0
  ) {
    const foodLog = await maybeQueueMayaFoodLogConfirmation({
      userId: input.userId,
      coach: input.coachId,
      userMessage: input.message,
      assistantText,
      alreadyConfirming: false,
      envelopeData: envelope.data,
      envelopeUi: envelope.ui,
      previousAssistantText: previousAssistant,
      modelSaysMeal: logSignal?.kind === "meal",
    });
    actionTruth = [...actionTruth, ...foodLog.truths];
    if (foodLog.confirmation) confirmation = foodLog.confirmation;

    if (
      confirmation &&
      chatAnswer === "yes" &&
      input.coachId === "maya" &&
      previousOffersMealSave(previousAssistant)
    ) {
      try {
        const applied = await confirmLatestPendingAnalytics(input.userId, input.coachId);
        if (applied) {
          appliedExistingConfirmation = true;
          const reconstructedId = confirmation?.pendingId;
          if (reconstructedId) {
            resolvedConfirmations.push({ pendingId: reconstructedId, status: "confirmed" });
          }
          confirmation = undefined;
          actionTruth = [
            ...actionTruth.filter((t) => t.status !== "PENDING_CONFIRMATION"),
            ...truthsFromChatYes(applied),
          ];
        }
      } catch (error) {
        logger.warn("[orchestrator] reconstructed meal yes failed", {
          error: error instanceof Error ? error.message : "unknown",
        });
      }
    }
  }

  const mealSaved = actionTruth.some(
    (t) => t.tool === "saveMealMacros" && t.status === "SUCCEEDED",
  );
  let waterSaved = actionTruth.some(
    (t) => t.tool === "recordHydration" && t.status === "SUCCEEDED",
  );

  if (!input.dryRun && !confirmation && !appliedExistingConfirmation) {
    // A card that cannot be stored must not cost the user the reply itself.
    try {
      const coachLog = await maybeQueueCoachLogConfirmation({
        userId: input.userId,
        coach: input.coachId,
        userMessage: input.message,
        assistantText,
        previousAssistantMessage: previousAssistant,
        alreadyConfirming: Boolean(confirmation),
        modelSignal: logSignal,
      });
      actionTruth = [...actionTruth, ...coachLog.truths];
      if (coachLog.confirmation) confirmation = coachLog.confirmation;
      if (
        coachLog.truths.some(
          (t) => t.tool === "recordHydration" && t.status === "SUCCEEDED",
        )
      ) {
        waterSaved = true;
      }
    } catch (error) {
      logger.warn("[orchestrator] coach log card failed", {
        error: error instanceof Error ? error.message : "unknown",
      });
    }
  }

  // Downgrade invalid Alex program cards.
  const idValidationFailed = post.truths.some(
    (t) =>
      t.tool === "validateExerciseIds" && t.status === "FAILED",
  );
  if (idValidationFailed) {
    const keepPlanUi = hasWorkoutPlanUi(envelope);
    envelope = {
      ...envelope,
      message:
        scrubFalseSuccessClaims(envelope.message, actionTruth) ||
        envelope.message,
      data: {
        ...(typeof envelope.data === "object" && envelope.data
          ? envelope.data
          : {}),
        status: "proposed",
        exercise_validation: "failed",
      },
      ...(keepPlanUi ? {} : { ui: undefined }),
    };
    assistantText = envelope.message;
  }

  assistantText = ensureMayaAlexHandoff({
    text: relabelMayaMacroLabels({
      text: ensureMayaMealSaveAsk({
        text: ensureMayaMealWaterReminder({
          text: sanitizeCoachVisibleText(
            coachVisibleMessage(scrubFalseSuccessClaims(assistantText, actionTruth)),
            input.locale,
            input.coachId,
          ),
          locale: input.locale,
          coachId: input.coachId,
          intent,
          userMessage: input.message,
        }),
        locale: input.locale,
        coachId: input.coachId,
        intent,
        userMessage: input.message,
      }),
      locale: input.locale,
      coachId: input.coachId,
    }),
    locale: input.locale,
    coachId: input.coachId,
    userMessage: input.message,
  });
  if (
    isCoachRetryLine(assistantText) &&
    isUsableCoachReply(streamedVisible)
  ) {
    assistantText = streamedVisible.trim();
  }
  assistantText = ensureStructuredPlanVisible({
    intent,
    message: assistantText,
    ui: envelope.ui,
    data: envelope.data,
  });
  envelope = ensureAlexWeeklyCardio({
    coachId: input.coachId,
    intent,
    locale: input.locale,
    userState: input.userState,
    envelope: { ...envelope, message: assistantText },
  });
  assistantText = envelope.message;
  if (input.coachId === "alex") {
    const userGender =
      input.userState?.match(/\buser_gender:\s*(male|female)\b/i)?.[1]?.toLowerCase() ??
      null;
    assistantText = scrubAlexGenderedAddress({
      text: assistantText,
      locale: input.locale,
      userGender,
    });
  }
  if (input.coachId === "kai") {
    assistantText = scrubKaiEarlyBuddyWords(assistantText, input.userState, input.locale);
  }
  assistantText = ensureMayaAnalyticsSavedAck({
    text: assistantText,
    locale: input.locale,
    coachId: input.coachId,
    mealSaved,
    waterSaved,
  });
  envelope = attachSpokenRichCard({
    coachId: input.coachId,
    intent,
    envelope: { ...envelope, message: assistantText },
    assistantText,
  });

  if (assistantText.length > streamedVisible.length) {
    const rest = assistantText.slice(streamedVisible.length);
    const chunkSize = 48;
    for (let i = 0; i < rest.length; i += chunkSize) {
      yield {
        event: "delta",
        data: { content: rest.slice(i, i + chunkSize) },
      };
    }
  }

  if (usageTokens <= 0) {
    const promptChars = compiled.messages.reduce(
      (n, m) => n + m.content.length,
      0,
    );
    usageTokens = Math.ceil((promptChars + assistantText.length) / 4);
  }
  // No usage reported: charge the estimate as uncached Claude input and output.
  const allowanceTokens = allowanceTokensForUsage(
    providerUsage ?? { provider: "anthropic", prompt_tokens: 0, completion_tokens: 0, total_tokens: usageTokens },
  );

  telemetry = withProviderUsage(telemetry, providerUsage, {
    modelCallCount,
    visionCallCount: 0,
    latencyMs: Date.now() - startedAt,
  });

  const messageType = messageTypeForIntent(intent, envelope);

  // Programming without apply backend is never an applied workout_plan claim.
  if (intent === "programming" && envelope.data) {
    const data =
      typeof envelope.data === "object" && envelope.data
        ? { ...(envelope.data as Record<string, unknown>) }
        : {};
    if (!data.status) data.status = "proposed";
    if (data.status === "applied") data.status = "proposed";
    envelope = { ...envelope, data };
  }

  let payload: Record<string, unknown> | null =
    messageType === "text" && !envelope.data && !envelope.ui && !confirmation
      ? {
          schema_version: envelope.schema_version,
          coach: envelope.coach,
          intent: envelope.intent,
        }
      : payloadFromEnvelope(envelope);

  if (
    payload &&
    messageType !== "text" &&
    envelope.data &&
    typeof envelope.data === "object" &&
    payload.ui === undefined
  ) {
    payload = { ...payload, ui: envelope.data };
  }

  if (confirmation && payload) {
    payload = {
      ...payload,
      // Whole card: kind and numbers, so the right boxes show after a reload.
      confirmation: Object.fromEntries(
        Object.entries(confirmation).filter(([, value]) => value !== undefined),
      ),
      saved: false,
    };
  }

  payload = enforceActionTruthOnPayload(payload, actionTruth);

  out.meta = {
    intent,
    envelope,
    messageType,
    payload,
    usageTokens,
    allowanceTokens,
    modelCallCount,
    telemetry,
    awaitUser,
    assistantText,
    maxTokens: ctx.maxTokens,
    finishReason: streamFinishReason,
    actionTruth,
    confirmation,
    ...(resolvedConfirmations.length > 0 ? { resolvedConfirmations } : {}),
  };
}
