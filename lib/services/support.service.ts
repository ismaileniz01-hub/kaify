import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { ApiError } from "@/lib/api/errors";
import { logger } from "@/lib/logger";
import { mapProfileRow, type ProfileDTO } from "@/lib/types/domain.types";
import { createNotification } from "@/lib/services/notifications.service";

export type SupportTicketDTO = {
  id: string;
  subject: string;
  status: "open" | "closed";
  updatedAt: string;
  messages: SupportMessageDTO[];
};

export type SupportMessageDTO = {
  id: string;
  sender: "user" | "admin";
  body: string;
  createdAt: string;
};

function supportDb() {
  return createAdminSupabaseClient();
}

type SupportReadClient = ReturnType<typeof supportDb> | Awaited<ReturnType<typeof createServerSupabaseClient>>;

async function listTicketMessages(
  ticketId: string,
  db: SupportReadClient = supportDb(),
): Promise<SupportMessageDTO[]> {
  const { data, error } = await db
    .from("support_messages")
    .select("id, sender, body, created_at")
    .eq("ticket_id", ticketId)
    .order("created_at", { ascending: true });

  if (error) {
    logger.error("[support] load messages failed", { error: error.message });
    throw new ApiError("INTERNAL_ERROR", "Could not load support messages.");
  }

  return (data ?? []).map((m) => ({
    id: m.id,
    sender: m.sender,
    body: m.body,
    createdAt: m.created_at,
  }));
}

function toTicketDto(
  row: {
    id: string;
    subject: string;
    status: string;
    updated_at: string;
  },
  messages: SupportMessageDTO[],
): SupportTicketDTO {
  return {
    id: row.id,
    subject: row.subject,
    status: row.status === "closed" ? "closed" : "open",
    updatedAt: row.updated_at,
    messages,
  };
}

/** Read-only: opening Settings → Contact must not create an empty hub ticket. */
export async function getUserSupportTicket(userId: string): Promise<SupportTicketDTO> {
  // K-055: the caller's own ticket and messages, read under RLS.
  const supabase = await createServerSupabaseClient();
  const { data: rows, error: listError } = await supabase
    .from("support_tickets")
    .select("id, subject, status, updated_at")
    .eq("user_id", userId)
    .eq("status", "open")
    .order("updated_at", { ascending: false })
    .limit(1);

  if (listError) {
    logger.error("[support] load user ticket failed", { error: listError.message });
    throw new ApiError("INTERNAL_ERROR", "Could not load the support ticket.");
  }

  const existing = rows?.[0];
  if (!existing) {
    return {
      id: "",
      subject: "Support request",
      status: "open",
      updatedAt: new Date(0).toISOString(),
      messages: [],
    };
  }

  return toTicketDto(existing, await listTicketMessages(existing.id, supabase));
}

export async function getOrCreateUserTicket(userId: string): Promise<SupportTicketDTO> {
  const existing = await getUserSupportTicket(userId);
  if (existing.id) return existing;

  const admin = supportDb();
  const { data: created, error } = await admin
    .from("support_tickets")
    .insert({ user_id: userId, subject: "Support request" })
    .select("id, subject, status, updated_at")
    .single();
  if (error || !created) {
    logger.error("[support] create ticket failed", { error: error?.message });
    throw new ApiError("INTERNAL_ERROR", "Could not create the support ticket.");
  }
  return toTicketDto(created, []);
}

export async function sendUserSupportMessage(
  userId: string,
  body: string,
): Promise<SupportTicketDTO> {
  const trimmed = body.trim();
  if (!trimmed) throw new ApiError("VALIDATION_ERROR", "The message cannot be empty.");

  const admin = supportDb();
  const ticket = await getOrCreateUserTicket(userId);

  const { error } = await admin.from("support_messages").insert({
    ticket_id: ticket.id,
    sender: "user",
    body: trimmed,
  });
  if (error) {
    logger.error("[support] send user message failed", { error: error.message });
    throw new ApiError("INTERNAL_ERROR", "Could not send the message.");
  }

  await admin
    .from("support_tickets")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", ticket.id);

  return getOrCreateUserTicket(userId);
}

export type AdminSupportTicketSummary = {
  id: string;
  userId: string;
  userName: string;
  userEmail: string | null;
  subject: string;
  status: string;
  updatedAt: string;
  lastMessage: string;
};

type PostgrestLikeError = {
  message?: string;
  code?: string;
  details?: string;
  hint?: string;
};

function logSupportQueryError(scope: string, error: PostgrestLikeError): void {
  logger.error(`[support] ${scope}`, {
    code: error.code,
    message: error.message,
    details: error.details,
    hint: error.hint,
  });
}

const LAST_MESSAGE_CHUNK = 20;

async function loadLastMessageBodies(
  ticketIds: string[],
): Promise<Map<string, string>> {
  const admin = supportDb();
  const lastBodyByTicket = new Map<string, string>();

  for (let i = 0; i < ticketIds.length; i += LAST_MESSAGE_CHUNK) {
    const chunk = ticketIds.slice(i, i + LAST_MESSAGE_CHUNK);
    const rows = await Promise.all(
      chunk.map(async (ticketId) => {
        const { data, error } = await admin
          .from("support_messages")
          .select("ticket_id, body")
          .eq("ticket_id", ticketId)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (error) {
          logSupportQueryError("list last message failed", error);
          return null;
        }
        return data;
      }),
    );

    for (const row of rows) {
      if (row?.ticket_id && typeof row.body === "string") {
        lastBodyByTicket.set(row.ticket_id, row.body);
      }
    }
  }

  return lastBodyByTicket;
}

async function listAdminSupportTicketsViaTables(): Promise<AdminSupportTicketSummary[]> {
  const admin = supportDb();
  const { data: tickets, error: ticketsError } = await admin
    .from("support_tickets")
    .select("id, user_id, subject, status, updated_at")
    .order("updated_at", { ascending: false })
    .limit(100);

  if (ticketsError) {
    logSupportQueryError("list tickets failed", ticketsError);
    throw new ApiError("INTERNAL_ERROR", "Could not load the support inbox.");
  }

  const list = tickets ?? [];
  if (list.length === 0) return [];

  const userIds = [...new Set(list.map((t) => t.user_id))];
  const ticketIds = list.map((t) => t.id);

  const [{ data: profiles, error: profilesError }, lastBodyByTicket] = await Promise.all([
    admin.from("profiles").select("id, display_name").in("id", userIds),
    loadLastMessageBodies(ticketIds),
  ]);

  if (profilesError) {
    logger.warn("[support] list profiles failed", {
      code: profilesError.code,
      message: profilesError.message,
      details: profilesError.details,
      hint: profilesError.hint,
    });
  }

  const nameByUser = new Map<string, string>();
  for (const p of profiles ?? []) {
    nameByUser.set(p.id, p.display_name?.trim() || "User");
  }

  const withMessages = list.filter((t) => lastBodyByTicket.has(t.id));
  const source = withMessages.length > 0 ? withMessages : list;

  return source.map((t) => ({
    id: t.id,
    userId: t.user_id,
    userName: nameByUser.get(t.user_id) ?? "User",
    userEmail: null,
    subject: t.subject,
    status: t.status,
    updatedAt: t.updated_at,
    lastMessage: lastBodyByTicket.get(t.id) ?? t.subject,
  }));
}

export async function listAdminSupportTickets(): Promise<AdminSupportTicketSummary[]> {
  const admin = supportDb();
  const { data, error } = await admin.rpc("admin_list_support_inbox", {
    p_limit: 100,
  });

  if (!error && Array.isArray(data) && data.length > 0) {
    return data.map((row) => ({
      id: row.id,
      userId: row.user_id,
      userName: row.user_name?.trim() || "User",
      userEmail: null,
      subject: row.subject,
      status: row.status,
      updatedAt: row.updated_at,
      lastMessage: row.last_message || row.subject,
    }));
  }

  if (error) {
    logSupportQueryError("admin_list_support_inbox rpc failed", error);
  }

  return listAdminSupportTicketsViaTables();
}

export async function getAdminSupportTicket(ticketId: string): Promise<{
  ticket: AdminSupportTicketSummary;
  messages: SupportMessageDTO[];
  profile: ProfileDTO | null;
}> {
  const admin = supportDb();
  const { data: t } = await admin
    .from("support_tickets")
    .select("id, user_id, subject, status, updated_at")
    .eq("id", ticketId)
    .maybeSingle();

  if (!t) throw new ApiError("NOT_FOUND", "Ticket not found.");

  const [{ data: profile }, email] = await Promise.all([
    admin.from("profiles").select("*").eq("id", t.user_id).maybeSingle(),
    admin.auth.admin
      .getUserById(t.user_id)
      .then((res) => res.data.user?.email ?? null)
      .catch(() => null),
  ]);

  const dto = profile ? mapProfileRow(profile) : null;
  const messages = await listTicketMessages(ticketId);

  return {
    ticket: {
      id: t.id,
      userId: t.user_id,
      userName: dto?.displayName ?? "User",
      userEmail: email,
      subject: t.subject,
      status: t.status,
      updatedAt: t.updated_at,
      lastMessage: messages.at(-1)?.body ?? "",
    },
    messages,
    profile: dto,
  };
}

export async function sendAdminSupportReply(
  ticketId: string,
  body: string,
): Promise<void> {
  const trimmed = body.trim();
  if (!trimmed) throw new ApiError("VALIDATION_ERROR", "The message cannot be empty.");

  const admin = supportDb();
  const { data: ticket } = await admin
    .from("support_tickets")
    .select("user_id")
    .eq("id", ticketId)
    .maybeSingle();

  if (!ticket) throw new ApiError("NOT_FOUND", "Ticket not found.");

  const { error } = await admin.from("support_messages").insert({
    ticket_id: ticketId,
    sender: "admin",
    body: trimmed,
  });
  if (error) throw new ApiError("INTERNAL_ERROR", "Could not send the reply.");

  await admin
    .from("support_tickets")
    .update({ updated_at: new Date().toISOString(), status: "open" })
    .eq("id", ticketId);

  const preview =
    trimmed.length > 120 ? `${trimmed.slice(0, 117)}…` : trimmed;

  await createNotification({
    userId: ticket.user_id,
    type: "system",
    titleKey: "notif.support_reply.title",
    bodyKey: "notif.support_reply.body",
    params: { preview },
    dedupKey: `support_reply:${ticketId}:${Date.now()}`,
  });
}
