import { ApiError } from "@/lib/api/errors";
import type { FeedbackReason } from "@/lib/chat/feedback";
import { logger } from "@/lib/logger";
import { createServerSupabaseClient } from "@/lib/supabase/server";

/** rate_coach_message() is not in this database yet (migration 20261222180000). */
function isMissingFunction(error: { code?: string }): boolean {
  return error.code === "PGRST202" || error.code === "42883";
}

/** Rates one of the caller's own coach replies. A new rating replaces the old one. */
export async function rateCoachMessage(input: {
  messageId: string;
  rating: 1 | -1;
  reason?: FeedbackReason;
}): Promise<{ saved: boolean }> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("rate_coach_message", {
    p_message_id: input.messageId,
    p_rating: input.rating,
    p_reason: input.reason ?? null,
  });
  if (error) {
    if (!isMissingFunction(error)) {
      logger.error("[chat-feedback] save failed", { error: error.message });
      throw new ApiError("INTERNAL_ERROR", "Could not save the rating.");
    }
    // Before the migration the rating is kept in the logs only (no text, no user).
    logger.info("coach.feedback", { rating: input.rating, reason: input.reason ?? null });
    return { saved: false };
  }
  if (!data) throw new ApiError("NOT_FOUND", "Message not found.");
  return { saved: true };
}
