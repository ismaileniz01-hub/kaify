/**
 * A typed answer ("evet", "evet kaydet", "hayır", "sí", "да", or the coach's
 * own ⟦log:yes⟧ / ⟦log:no⟧) to the coach's open analytics card. It answers
 * THAT card, so a "yes" never opens a second card for the same thing (asked
 * again, then saved twice), and the old card stops asking in the chat.
 */
import { looksLikeChatNo, looksLikeChatYes } from "@/lib/kaios/analytics/chat-log";
import type { CoachLogSignal } from "@/lib/kaios/analytics/log-marker";
import {
  answerLatestPendingAnalytics,
  rejectPendingAnalytics,
} from "@/lib/services/analytics-confirmation.service";
import type { PendingAnalyticsPayload } from "@/lib/analytics/confirmation-payload";
import type { ActionTruthRecord } from "@/lib/kaios/tools/action-truth";
import { logger } from "@/lib/logger";

export type ResolvedCard = { pendingId: string; status: "confirmed" | "rejected" };

export type ChatCardAnswer = {
  chatAnswer: "yes" | "no" | null;
  resolved: ResolvedCard[];
  /** A card was confirmed or rejected by this message. */
  applied: boolean;
  /** The card was answered a moment ago (button, then "evet"): nothing to add. */
  answeredAlready: boolean;
  truths: ActionTruthRecord[];
};

/** Which way the message answers, for the coaches that open analytics cards. */
export function chatAnswerOf(
  coachId: string,
  message: string,
  logSignal: CoachLogSignal | null,
): "yes" | "no" | null {
  if (coachId !== "maya" && coachId !== "alex") return null;
  if (logSignal?.kind === "answer") return logSignal.yes ? "yes" : "no";
  if (looksLikeChatYes(message)) return "yes";
  if (looksLikeChatNo(message)) return "no";
  return null;
}

export async function answerOpenCardFromChat(params: {
  userId: string;
  coachId: string;
  message: string;
  logSignal: CoachLogSignal | null;
}): Promise<ChatCardAnswer> {
  const chatAnswer = chatAnswerOf(params.coachId, params.message, params.logSignal);
  const out: ChatCardAnswer = {
    chatAnswer,
    resolved: [],
    applied: false,
    answeredAlready: false,
    truths: [],
  };
  if (!chatAnswer) return out;
  try {
    const answered = await answerLatestPendingAnalytics(params.userId, params.coachId, chatAnswer);
    if (answered.outcome === "confirmed") {
      out.applied = true;
      out.resolved.push({ pendingId: answered.pendingId, status: "confirmed" });
      if (answered.payload) out.truths = truthsFromChatYes(answered.payload);
    } else if (answered.outcome === "rejected") {
      out.applied = true;
      out.resolved.push({ pendingId: answered.pendingId, status: "rejected" });
    } else if (answered.outcome === "already") {
      out.answeredAlready = true;
      out.resolved.push({
        pendingId: answered.pendingId,
        status: answered.status === "rejected" ? "rejected" : "confirmed",
      });
    }
  } catch (error) {
    logger.warn("[orchestrator] chat answer to card failed", {
      error: error instanceof Error ? error.message : "unknown",
    });
  }
  return out;
}

/**
 * A bare yes/no brings nothing new: a card the model opened again in the same
 * turn would ask again (and could be saved twice), so it is closed and its
 * pending truth dropped.
 */
export async function closeReofferedCard(
  userId: string,
  newId: string,
  resolved: ResolvedCard[],
  truths: ActionTruthRecord[],
): Promise<ActionTruthRecord[]> {
  if (!resolved.some((r) => r.pendingId === newId)) {
    await rejectPendingAnalytics(userId, newId).catch(() => {});
  }
  return truths.filter(
    (t) =>
      t.status !== "PENDING_CONFIRMATION" ||
      (t.data as { pendingId?: unknown } | undefined)?.pendingId !== newId,
  );
}

export function truthsFromChatYes(
  applied: PendingAnalyticsPayload,
): ActionTruthRecord[] {
  const truths: ActionTruthRecord[] = [];
  if (applied.meal) {
    truths.push({
      status: "SUCCEEDED",
      tool: "saveMealMacros",
      message: "Confirmed from chat yes",
      data: { saved: true, ...applied.meal },
    });
  }
  const waterLiters = Number(
    applied.delta?.waterLiters ?? applied.patch?.waterLiters ?? applied.patch?.water_liters,
  );
  if (Number.isFinite(waterLiters) && waterLiters > 0) {
    truths.push({
      status: "SUCCEEDED",
      tool: "recordHydration",
      message: "Confirmed from chat yes",
      data: { saved: true, waterLiters },
    });
  }
  const workouts = Number(applied.delta?.workoutsCompleted);
  if (Number.isFinite(workouts) && workouts > 0) {
    truths.push({
      status: "SUCCEEDED",
      tool: "logWorkout",
      message: "Confirmed from chat yes",
      data: { saved: true, ...applied.delta },
    });
  } else if (
    truths.length === 0 &&
    applied.patch &&
    Object.keys(applied.patch).length > 0
  ) {
    truths.push({
      status: "SUCCEEDED",
      tool: "logWorkout",
      message: "Confirmed from chat yes",
      data: { saved: true, ...applied.patch },
    });
  }
  return truths;
}
