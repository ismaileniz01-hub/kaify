import { createServerSupabaseClient } from "@/lib/supabase/server";
import { ApiError } from "@/lib/api/errors";
import { canUseTeamChat } from "@/lib/billing/team-chat-access";
import { runCouncilTurn } from "@/lib/kaios/council/turns";
import { aiCopy } from "@/lib/ai/ai-copy";
import { mapChatMessageRow, type ChatMessageDTO } from "@/lib/types/domain.types";
import { CHAT_MESSAGE_LIST_COLUMNS } from "@/lib/services/chat-message-columns";
import { decryptMessageRows } from "@/lib/security/field-crypto";

export { teamMeetingWeekKey } from "@/lib/team/meeting-week";

/**
 * Team chat reads. The weekly meeting itself is the KAIOS council
 * (lib/kaios/council/turns.ts); the older one-shot meeting was removed (K-052).
 */
export async function getTeamChatHistory(userId: string): Promise<ChatMessageDTO[]> {
  // K-055: own rows only, under RLS.
  const supabase = await createServerSupabaseClient();

  const { data, error } = await supabase
    .from("chat_messages")
    .select(CHAT_MESSAGE_LIST_COLUMNS)
    .eq("user_id", userId)
    .eq("thread_type", "team")
    .order("created_at", { ascending: true })
    .limit(50);

  if (error) {
    throw new ApiError("INTERNAL_ERROR", "Could not load the team chat.");
  }

  return decryptMessageRows(data).map(mapChatMessageRow);
}

export async function assertTeamChatUnlocked(userId: string): Promise<void> {
  const supabase = await createServerSupabaseClient();
  const { data } = await supabase
    .from("profiles")
    .select("team_chat_unlocked, tier")
    .eq("id", userId)
    .single();

  if (!canUseTeamChat({ tier: data?.tier, teamChatUnlocked: data?.team_chat_unlocked })) {
    const isEssential = !data?.tier || data.tier === "essential";
    throw new ApiError(
      "FORBIDDEN",
      isEssential
        ? aiCopy(undefined, "team_unlock_essential")
        : aiCopy(undefined, "team_unlock_streak"),
    );
  }
}

export { runCouncilTurn };
