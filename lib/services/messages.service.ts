import { createServerSupabaseClient } from "@/lib/supabase/server";
import { logger } from "@/lib/logger";
import { decryptMessageRows } from "@/lib/security/field-crypto";
import { CONTACTS, type ContactId } from "@/lib/contacts";

export type InboxCoachDTO = {
  coachId: string;
  name: string;
  role: string;
  avatarUrl: string;
  preview: string;
  time: string;
  createdAt: string | null;
  unreadCount: number;
};

type InboxPreviewRow = {
  coach_id: string;
  content: string | null;
  created_at: string;
  sender: string;
};

export async function getInbox(): Promise<InboxCoachDTO[]> {
  const supabase = await createServerSupabaseClient();
  const coachIds = ["alex", "maya", "leo", "kai"] as const satisfies readonly ContactId[];

  // Single round-trip: latest direct message per coach (RLS-scoped RPC).
  const { data, error } = await supabase.rpc("get_inbox_previews", {
    p_coach_ids: coachIds as unknown as string[],
  });

  if (error) {
    logger.error("[messages.service] inbox previews error", { error: error.message });
  }

  const latestByCoach = new Map<string, InboxPreviewRow>();
  for (const row of decryptMessageRows((data ?? []) as InboxPreviewRow[])) {
    latestByCoach.set(row.coach_id, row);
  }

  return coachIds.map((coachId) => {
    const latest = latestByCoach.get(coachId);
    const meta = CONTACTS[coachId];
    const preview = latest?.content?.slice(0, 60) ?? meta.previewKey;

    return {
      coachId,
      name: meta.name,
      role: meta.roleKey,
      avatarUrl: meta.avatar,
      preview,
      time: "",
      createdAt: latest?.created_at ?? null,
      unreadCount: latest?.sender === "coach" ? 1 : 0,
    };
  });
}
