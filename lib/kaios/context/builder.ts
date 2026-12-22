import { selectCacheStableCapsules, intentToCapsuleTask } from "@/lib/kaios/capsules";
import {
  looksLikeFoodConsumption,
  looksLikeFoodDistress,
  looksLikeHydrationLog,
  looksLikeMealSaveFollowUp,
  outputBudgetForCoach,
  resolveIntent,
  type Intent,
} from "@/lib/kaios/routing/intent";
import {
  buildTokenBreakdown,
  estimateCharsToTokens,
  estimateTextTokens,
} from "@/lib/kaios/telemetry/tokens";
import { splitSafetyAndGeneralState } from "@/lib/kaios/context/safety-state";
import {
  classifyShortTurn,
  continuationHint,
  lastAssistantMessage,
  looksLikeFitnessCoachingProposal,
  isThanksOnly,
} from "@/lib/kaios/context/short-turn";
import { isReturnAfterDays } from "@/lib/kaios/compiler/turn-moment";
import type {
  BuildRuntimeContextInput,
  ContextTier,
  RuntimeContext,
} from "@/lib/kaios/context/types";

const MAX_MEMORY_ITEMS = 8;

/** Pure greetings that do not need relationship continuity. */
const BARE_GREETING_RE =
  /^(?:hi|hello|hey|yo|sup|selam|merhaba|sa|naber|günaydın|iyi akşamlar|iyi geceler|what's up|whats up|nasılsın|nasilsin|how are you|how're you|hallo|salut|hola|ciao|مرحبا)(?:[\s,]+(?:hi|hello|hey|yo|sup|selam|merhaba|naber|nasılsın|nasilsin|what's up|whats up|how are you|how're you|naber|iyi misin))?(?:[\s!.?]*)?$/i;

const CONTINUITY_CUE_RE =
  /\b(hatırlıyor|hatirliyor|remember|yine|same|yine olmadı|yine olmadi|boktan|same shit|dün|dun|geçen|gecen|last (?:time|week|night)|you said|demiştin|demistin|again|hala|hâlâ|still)\b/i;

function isGreetingLike(message: string): boolean {
  const msg = message.trim();
  if (msg.length === 0) return true;
  if (BARE_GREETING_RE.test(msg)) return true;
  if (msg.length <= 48 && !CONTINUITY_CUE_RE.test(msg)) {
    return /^(hi|hello|hey|yo|sup|selam|merhaba|naber|sa|nasılsın|nasilsin|hallo|hola|salut|ciao)\b/i.test(
      msg,
    );
  }
  return false;
}

function needsContinuity(
  intent: Intent,
  message: string,
  input: BuildRuntimeContextInput,
  shortTurnNeedsContinuation: boolean,
): boolean {
  if (shortTurnNeedsContinuation) return true;
  const msg = message.trim();
  if (CONTINUITY_CUE_RE.test(msg)) return true;
  if (/\b(remember|hatır)\b/i.test(msg)) return true;
  if (intent === "unknown") return true;
  if (intent === "motivation" || intent === "hydration") return true;
  if (intent === "casual") {
    if (isGreetingLike(msg)) return false;
    return (
      (input.conversationTurns?.length ?? 0) > 0 ||
      (input.memoryItems?.length ?? 0) > 0
    );
  }
  return false;
}

function resolveTier(
  intent: Intent,
  input: BuildRuntimeContextInput,
  shortTurnNeedsContinuation: boolean,
): ContextTier {
  if (
    intent === "programming" ||
    intent === "council_turn" ||
    intent === "council_decision" ||
    intent === "meal_plan" ||
    intent === "tool_action"
  ) {
    return 3;
  }

  const continuity = needsContinuity(
    intent,
    input.message,
    input,
    shortTurnNeedsContinuation,
  );
  const hasMemory = (input.memoryItems?.length ?? 0) > 0;
  const hasHistory = (input.conversationTurns?.length ?? 0) > 0;

  // Bare greetings stay tier 0 only when short-turn says no continuation.
  if (intent === "casual" && !continuity && !shortTurnNeedsContinuation) {
    return 0;
  }

  if (shortTurnNeedsContinuation && hasHistory) return 2;
  if (continuity && (hasMemory || hasHistory)) return 2;
  if (hasMemory || hasHistory) return 2;

  if (input.userState?.trim()) return 1;

  if (intent === "motivation" || intent === "hydration") return 1;

  if (intent === "casual" && continuity && input.userState?.trim()) return 1;

  return continuity ? 1 : 0;
}

function compactTeamFacts(facts: string[] | undefined): string[] | undefined {
  if (!facts || facts.length === 0) return undefined;
  const compact = facts
    .map((f) => f.trim())
    .filter((f) => f.length > 0 && f.length <= 180)
    .filter((f) => !/you are (alex|maya|leo|kai)\b/i.test(f))
    .slice(0, 6);
  return compact.length > 0 ? compact : undefined;
}

/**
 * Chat thinking depth per coach (owner's choice, Dec 21): Kai and Leo text
 * chat low, Alex and Maya on the configured default (medium). Under 18: Alex
 * low, Leo back on the default. Photos and body scans are not chat turns and
 * keep their own settings.
 */
export function coachTurnEffort(coach: string, userState?: string): "low" | "high" | undefined {
  // A/B knob without a code change: KAIOS_KAI_EFFORT=low, medium or high per coach.
  const raw: Record<string, string | undefined> = {
    kai: process.env.KAIOS_KAI_EFFORT,
    alex: process.env.KAIOS_ALEX_EFFORT,
    maya: process.env.KAIOS_MAYA_EFFORT,
    leo: process.env.KAIOS_LEO_EFFORT,
  };
  const override = raw[coach]?.trim().toLowerCase();
  if (override === "low") return "low";
  if (override === "medium") return undefined;
  if (override === "high") return "high";
  const under18 = /\buser_age_band:\s*under_18\b/i.test(userState ?? "");
  switch (coach) {
    case "kai":
      return "low";
    case "leo":
      return under18 ? undefined : "low";
    case "alex":
      return under18 ? "low" : undefined;
    default:
      return undefined;
  }
}

/**
 * Selects only the blocks justified by intent + tier and estimates section tokens.
 */
export function buildRuntimeContext(
  input: BuildRuntimeContextInput,
): RuntimeContext {
  const previousAssistant = lastAssistantMessage(input.conversationTurns);
  const shortTurn = classifyShortTurn({
    message: input.message,
    previousAssistantMessage: previousAssistant,
    hasRecentHistory: (input.conversationTurns?.length ?? 0) > 0,
  });

  const intent =
    input.intent ??
    resolveIntent({
      coach: input.coach,
      message: input.message,
      route: input.route,
      hasImage: input.hasImage,
      workflow: input.workflow,
      previousAssistantMessage: previousAssistant ?? undefined,
      hasRecentHistory: (input.conversationTurns?.length ?? 0) > 0,
    });

  const tier = resolveTier(intent, input, shortTurn.needsContinuation);
  const locale = input.locale?.trim() || "en";

  const capsules = [...selectCacheStableCapsules(input.coach)];
  let activeTask = intentToCapsuleTask(intent);
  if (input.coach === "maya") {
    if (
      looksLikeHydrationLog(input.message) &&
      !looksLikeFoodConsumption(input.message)
    ) {
      activeTask = "hydration";
    } else if (
      (looksLikeFoodConsumption(input.message) && !looksLikeFoodDistress(input.message)) ||
      looksLikeMealSaveFollowUp(input.message)
    ) {
      activeTask = "food_log";
    }
  }
  if (shortTurn.needsContinuation && input.coach === "kai") {
    activeTask = `${activeTask}+continuation`;
    if (looksLikeFitnessCoachingProposal(previousAssistant)) {
      activeTask = `${activeTask}+motivation`;
    }
  }
  const contHint = continuationHint(shortTurn, previousAssistant);

  const maxTokens = outputBudgetForCoach(input.coach, intent, input.message, {
    needsContinuation: shortTurn.needsContinuation,
  });

  const { safetyState, stickyState, generalState } = splitSafetyAndGeneralState(
    input.userState,
  );

  const userStateParts: string[] = [];
  if (safetyState) userStateParts.push(safetyState);
  if (stickyState) userStateParts.push(stickyState);
  if (tier >= 1 && generalState) userStateParts.push(generalState);
  else if (
    tier >= 1 &&
    input.userState?.trim() &&
    !safetyState &&
    !stickyState &&
    !generalState
  ) {
    userStateParts.push(input.userState.trim());
  }
  const userState =
    userStateParts.length > 0 ? userStateParts.join("; ") : undefined;

  const memoryItems =
    tier >= 2 && input.memoryItems && input.memoryItems.length > 0
      ? input.memoryItems
          .map((m) => m.trim())
          .filter(Boolean)
          .slice(0, MAX_MEMORY_ITEMS)
      : undefined;

  let conversationTurns =
    tier >= 2 && input.conversationTurns && input.conversationTurns.length > 0
      ? input.conversationTurns
      : undefined;

  // Short-turn continuation keeps the whole history window: it is read from
  // the prompt cache, and cutting it to the last few turns would change it on
  // every short reply. continuationHint points the coach at the last exchange.
  if (
    shortTurn.needsContinuation &&
    input.conversationTurns &&
    input.conversationTurns.length > 0
  ) {
    conversationTurns = input.conversationTurns;
  }

  const teamFacts =
    tier >= 1 ? compactTeamFacts(input.teamFacts) : undefined;

  const knowledge =
    tier >= 2 && input.knowledge && input.knowledge.length > 0
      ? input.knowledge
          .map((k) => k.trim())
          .filter(Boolean)
          .slice(0, tier >= 3 ? 8 : 4)
      : undefined;

  const outputSchemaName =
    input.outputSchemaName ??
    (intent === "programming"
      ? "workout_plan"
      : intent === "meal_analysis"
      ? "meal_analysis"
      : intent === "physique_analysis"
        ? "physique_analysis"
        : intent === "council_decision"
          ? "council_decision"
          : intent === "tool_action"
            ? "tool_action"
            : undefined);

  const capsuleText = capsules.join("\n\n");
  const trustedText = [
    userState ?? "",
    ...(memoryItems ?? []),
    ...(teamFacts ?? []),
  ]
    .filter(Boolean)
    .join("\n");
  const knowledgeText = (knowledge ?? []).join("\n");
  const historyText = (conversationTurns ?? [])
    .map((t) => t.content)
    .join("\n");
  const localeText = `Locale: ${locale}`;
  const outputHintText = outputSchemaName
    ? `Output contract: ${outputSchemaName}`
    : "";

  const breakdown = buildTokenBreakdown({
    core: estimateCharsToTokens(480),
    safety: estimateCharsToTokens(880),
    capsules: estimateTextTokens(capsuleText),
    locale: estimateTextTokens(localeText),
    trusted: estimateTextTokens(trustedText),
    knowledge: estimateTextTokens(knowledgeText),
    outputHint: estimateTextTokens(outputHintText),
    history: estimateTextTokens(historyText),
    userMessage: estimateTextTokens(input.message),
  });

  // Kai and Leo text at low effort (owner's choice), but at low effort the first
  // message after days away was answered as if last week were today. That one
  // message gets the default depth.
  const returning = isReturnAfterDays(input.clock);
  const coachEffort = coachTurnEffort(input.coach, input.userState);
  const turnEffort = returning && coachEffort === "low" ? undefined : coachEffort;
  const lightTurn =
    intent === "casual" &&
    !outputSchemaName &&
    !safetyState &&
    !returning &&
    ((shortTurn.function === "GREETING" && !shortTurn.needsContinuation) ||
      isThanksOnly(input.message));

  return {
    coach: input.coach,
    intent,
    locale,
    tier,
    lightTurn,
    // A weekly plan at low effort starts in 4-6 s instead of 10-13 s and reads
    // the same; with a health limit it keeps the deeper default.
    turnEffort: !outputSchemaName
      ? turnEffort
      : outputSchemaName === "workout_plan" && !safetyState
        ? "low"
        : turnEffort === "high"
          ? undefined
          : turnEffort,
    capsules,
    activeTask,
    continuationHint: contHint || undefined,
    userState,
    memoryBlock: input.memoryBlock?.trim() || undefined,
    memoryItems,
    teamFacts,
    knowledge,
    clock: input.clock,
    recentTurns: input.conversationTurns,
    conversationTurns,
    userMessage: input.message,
    outputSchemaName,
    maxTokens,
    breakdown,
  };
}
