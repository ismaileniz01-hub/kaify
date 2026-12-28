import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { ApiError } from "@/lib/api/errors";
import { logger } from "@/lib/logger";
import { resolveIsHubAdmin } from "@/lib/auth/admin-access";
import { createNotification } from "@/lib/services/notifications.service";
import { translateKey } from "@/lib/i18n/dictionary";
import { parseSupportSubject, supportSubject, type SupportTopic } from "@/lib/support/subject";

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

/** The newest part of a very long thread; older messages stay in the export. */
const MAX_THREAD_MESSAGES = 300;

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
    .order("created_at", { ascending: false })
    .limit(MAX_THREAD_MESSAGES);

  if (error) {
    logger.error("[support] load messages failed", { error: error.message });
    throw new ApiError("INTERNAL_ERROR", "Could not load support messages.");
  }

  return [...(data ?? [])].reverse().map((m) => ({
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
  // K-055: the caller's own ticket and messages, read under RLS. A closed
  // conversation is still shown; writing in it opens it again.
  const supabase = await createServerSupabaseClient();
  const { data: rows, error: listError } = await supabase
    .from("support_tickets")
    .select("id, subject, status, updated_at")
    .eq("user_id", userId)
    .order("status", { ascending: false })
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

/** What the member picked and the device they wrote from. */
export type SupportContext = { topic?: SupportTopic; client?: string | null };

export async function getOrCreateUserTicket(
  userId: string,
  context: SupportContext = {},
): Promise<SupportTicketDTO> {
  const existing = await getUserSupportTicket(userId);
  if (existing.id) return existing;

  const admin = supportDb();
  const { data: created, error } = await admin
    .from("support_tickets")
    .insert({ user_id: userId, subject: supportSubject(context.topic ?? "other", context.client) })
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
  context: SupportContext = {},
): Promise<SupportTicketDTO> {
  const trimmed = body.trim();
  if (!trimmed) throw new ApiError("VALIDATION_ERROR", "The message cannot be empty.");

  const admin = supportDb();
  const ticket = await getOrCreateUserTicket(userId, context);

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
    .update({
      updated_at: new Date().toISOString(),
      status: "open",
      ...(context.topic ? { subject: supportSubject(context.topic, context.client) } : {}),
    })
    .eq("id", ticket.id);

  await notifySupportTeam(userId, ticket.id);

  return getUserSupportTicket(userId);
}

/** One ring per conversation in this window, however many lines are typed. */
const TEAM_RING_WINDOW_MS = 5 * 60_000;

/**
 * Tells the people who answer support that somebody wrote. The message itself
 * stays out of it: a push shows on a locked screen and may name an illness.
 */
async function notifySupportTeam(userId: string, ticketId: string): Promise<void> {
  try {
    const admin = supportDb();
    const [{ data: team }, { data: writer }] = await Promise.all([
      admin.from("profiles").select("id").eq("role", "admin").limit(10),
      admin.from("profiles").select("display_name").eq("id", userId).maybeSingle(),
    ]);
    const window = Math.floor(Date.now() / TEAM_RING_WINDOW_MS);
    await Promise.all(
      (team ?? []).map(async ({ id }) => {
        if (!(await resolveIsHubAdmin(id))) return;
        await createNotification({
          userId: id,
          type: "system",
          titleKey: "notif.support_new.title",
          bodyKey: "notif.support_new.body",
          params: { name: writer?.display_name?.trim() || "User" },
          dedupKey: `support_new:${ticketId}:${window}`,
          url: "/admin/support",
        });
      }),
    );
  } catch (error) {
    // The message is saved either way; the inbox still shows it.
    logger.warn("[support] team notification failed", {
      error: error instanceof Error ? error.message : "unknown",
    });
  }
}

export type AdminSupportTicketSummary = {
  id: string;
  userId: string;
  userName: string;
  userEmail: string | null;
  topic: SupportTopic;
  /** Device and app version the member wrote from. */
  client: string | null;
  status: "open" | "closed";
  updatedAt: string;
  lastMessage: string;
  /** Open and not answered yet; also when it is unknown who wrote last. */
  waiting: boolean;
  /** On the plan that promises the first answer. */
  premium: boolean;
};

type AdminTicketRow = {
  id: string;
  user_id: string;
  subject: string;
  status: string;
  updated_at: string;
};

type LastMessage = { body: string; sender: string };

function toAdminSummary(
  row: AdminTicketRow,
  userName: string | null | undefined,
  last: LastMessage | undefined,
  userEmail: string | null = null,
): AdminSupportTicketSummary {
  const status = row.status === "closed" ? "closed" : "open";
  return {
    id: row.id,
    userId: row.user_id,
    userName: userName?.trim() || "User",
    userEmail,
    ...parseSupportSubject(row.subject),
    status,
    updatedAt: row.updated_at,
    lastMessage: last?.body ?? "",
    waiting: status === "open" && last?.sender !== "admin",
    premium: false,
  };
}

/**
 * Who waits comes first: Premium members, as the pricing page promises, then
 * everyone else, each with the longest wait on top. Closed talks come last.
 */
function byUrgency(a: AdminSupportTicketSummary, b: AdminSupportTicketSummary): number {
  const rank = (t: AdminSupportTicketSummary) =>
    t.waiting ? (t.premium ? 0 : 1) : t.status === "open" ? 2 : 3;
  if (rank(a) !== rank(b)) return rank(a) - rank(b);
  return a.waiting ? a.updatedAt.localeCompare(b.updatedAt) : b.updatedAt.localeCompare(a.updatedAt);
}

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

async function loadLastMessages(
  ticketIds: string[],
): Promise<Map<string, LastMessage>> {
  const admin = supportDb();
  const lastByTicket = new Map<string, LastMessage>();

  for (let i = 0; i < ticketIds.length; i += LAST_MESSAGE_CHUNK) {
    const chunk = ticketIds.slice(i, i + LAST_MESSAGE_CHUNK);
    const rows = await Promise.all(
      chunk.map(async (ticketId) => {
        const { data, error } = await admin
          .from("support_messages")
          .select("ticket_id, body, sender")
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
        lastByTicket.set(row.ticket_id, { body: row.body, sender: row.sender });
      }
    }
  }

  return lastByTicket;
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

  const [{ data: profiles, error: profilesError }, lastByTicket] = await Promise.all([
    admin.from("profiles").select("id, display_name").in("id", userIds),
    loadLastMessages(ticketIds),
  ]);

  if (profilesError) {
    logger.warn("[support] list profiles failed", {
      code: profilesError.code,
      message: profilesError.message,
      details: profilesError.details,
      hint: profilesError.hint,
    });
  }

  const nameByUser = new Map((profiles ?? []).map((p) => [p.id, p.display_name]));
  const withMessages = list.filter((t) => lastByTicket.has(t.id));
  const source = withMessages.length > 0 ? withMessages : list;

  return source.map((t) => toAdminSummary(t, nameByUser.get(t.user_id), lastByTicket.get(t.id)));
}

async function markPremium(
  tickets: AdminSupportTicketSummary[],
): Promise<AdminSupportTicketSummary[]> {
  if (tickets.length === 0) return tickets;
  const { data, error } = await supportDb()
    .from("profiles")
    .select("id")
    .eq("tier", "premium_max")
    .in("id", [...new Set(tickets.map((ticket) => ticket.userId))]);
  if (error) logSupportQueryError("list premium members failed", error);
  const premium = new Set((data ?? []).map((row) => row.id));
  return tickets.map((ticket) => ({ ...ticket, premium: premium.has(ticket.userId) }));
}

export async function listAdminSupportTickets(): Promise<AdminSupportTicketSummary[]> {
  return (await markPremium(await loadInbox())).sort(byUrgency);
}

async function loadInbox(): Promise<AdminSupportTicketSummary[]> {
  const admin = supportDb();
  const { data, error } = await admin.rpc("admin_list_support_inbox", {
    p_limit: 100,
  });

  if (error) {
    logSupportQueryError("admin_list_support_inbox rpc failed", error);
  }
  if (!error && Array.isArray(data) && data.length > 0) {
    // Before migration 20261228160000 the function does not say who wrote last.
    const senders = data.every((row) => row.last_sender)
      ? null
      : await loadLastMessages(data.map((row) => row.id));
    return data.map((row) =>
      toAdminSummary(row, row.user_name, {
        body: row.last_message,
        sender: row.last_sender ?? senders?.get(row.id)?.sender ?? "",
      }),
    );
  }

  return listAdminSupportTicketsViaTables();
}

/** For the panel's first screen; null when the inbox cannot be read. */
export async function countWaitingSupportTickets(): Promise<number | null> {
  try {
    return (await listAdminSupportTickets()).filter((ticket) => ticket.waiting).length;
  } catch {
    return null;
  }
}

/** What the person answering needs about the member, and nothing about health. */
export type AdminSupportMember = {
  tier: string | null;
  locale: string | null;
  countryCode: string | null;
  createdAt: string;
};

export type AdminSupportThread = {
  ticket: AdminSupportTicketSummary;
  messages: SupportMessageDTO[];
  member: AdminSupportMember | null;
  /** Ready answers, written in the member's language. */
  quickReplies: Record<QuickReply, string>;
};

const QUICK_REPLIES = ["checking", "more", "fixed", "plan", "bye"] as const;
type QuickReply = (typeof QUICK_REPLIES)[number];

async function quickReplies(locale: string | null | undefined, name: string) {
  const entries = await Promise.all(
    QUICK_REPLIES.map(async (id) => [
      id,
      await translateKey(locale, `support.reply.${id}`, { name }),
    ]),
  );
  return Object.fromEntries(entries) as Record<QuickReply, string>;
}

export async function getAdminSupportTicket(ticketId: string): Promise<AdminSupportThread> {
  const admin = supportDb();
  const { data: t } = await admin
    .from("support_tickets")
    .select("id, user_id, subject, status, updated_at")
    .eq("id", ticketId)
    .maybeSingle();

  if (!t) throw new ApiError("NOT_FOUND", "Ticket not found.");

  const [{ data: profile }, email, messages] = await Promise.all([
    admin
      .from("profiles")
      .select("display_name, tier, locale, country_code, created_at")
      .eq("id", t.user_id)
      .maybeSingle(),
    admin.auth.admin
      .getUserById(t.user_id)
      .then((res) => res.data.user?.email ?? null)
      .catch(() => null),
    listTicketMessages(ticketId),
  ]);

  const ticket = toAdminSummary(t, profile?.display_name, messages.at(-1), email);
  return {
    ticket,
    messages,
    quickReplies: await quickReplies(profile?.locale, ticket.userName),
    member: profile
      ? {
          tier: profile.tier,
          locale: profile.locale,
          countryCode: profile.country_code,
          createdAt: profile.created_at,
        }
      : null,
  };
}

export async function setSupportTicketStatus(
  ticketId: string,
  status: "open" | "closed",
): Promise<void> {
  const { data, error } = await supportDb()
    .from("support_tickets")
    .update({ status })
    .eq("id", ticketId)
    .select("id")
    .maybeSingle();
  if (error) {
    logSupportQueryError("set status failed", error);
    throw new ApiError("INTERNAL_ERROR", "Could not update the conversation.");
  }
  if (!data) throw new ApiError("NOT_FOUND", "Ticket not found.");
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
    url: "/settings/contact",
  });
}
