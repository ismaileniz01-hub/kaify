import { defineRoute } from "@/lib/api/route-handler";
import { getClientIP } from "@/lib/api-security";
import { ApiError } from "@/lib/api/errors";
import { recordAdminAction } from "@/lib/services/audit.service";
import {
  getAdminSupportTicket,
  listAdminSupportTickets,
  sendAdminSupportReply,
  setSupportTicketStatus,
} from "@/lib/services/support.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Support tickets hold user messages and contact details: every read is audited (K-094). */
export const GET = defineRoute(
  { route: "GET /api/admin/support", auth: "admin" },
  async ({ user, request }) => {
    const ticketId = new URL(request.url).searchParams.get("ticketId");
    if (ticketId) {
      const ticket = await getAdminSupportTicket(ticketId);
      await recordAdminAction({
        adminId: user.id,
        action: "support.ticket_read",
        targetType: "support_ticket",
        targetId: ticketId,
        ip: getClientIP(request),
      });
      return ticket;
    }
    const tickets = await listAdminSupportTickets();
    await recordAdminAction({
      adminId: user.id,
      action: "support.list_read",
      targetType: "support_ticket",
      metadata: { count: tickets.length },
      ip: getClientIP(request),
    });
    return { tickets };
  },
);

export const POST = defineRoute(
  { route: "POST /api/admin/support", auth: "admin" },
  async ({ user, request }) => {
    const raw = (await request.json().catch(() => null)) as {
      ticketId?: string;
      message?: string;
    } | null;
    const ticketId = typeof raw?.ticketId === "string" ? raw.ticketId : "";
    const message = typeof raw?.message === "string" ? raw.message : "";
    await sendAdminSupportReply(ticketId, message);
    await recordAdminAction({
      adminId: user.id,
      action: "support.reply",
      targetType: "support_ticket",
      targetId: ticketId,
      ip: getClientIP(request),
    });
    return getAdminSupportTicket(ticketId);
  },
);

/** Close a finished conversation, or open it again. */
export const PATCH = defineRoute(
  { route: "PATCH /api/admin/support", auth: "admin" },
  async ({ user, request }) => {
    const raw = (await request.json().catch(() => null)) as {
      ticketId?: unknown;
      status?: unknown;
    } | null;
    const ticketId = typeof raw?.ticketId === "string" ? raw.ticketId : "";
    const status = raw?.status;
    if (!ticketId || (status !== "open" && status !== "closed")) {
      throw new ApiError("VALIDATION_ERROR", "Choose a conversation and a status.");
    }
    await setSupportTicketStatus(ticketId, status);
    await recordAdminAction({
      adminId: user.id,
      action: status === "closed" ? "support.close" : "support.reopen",
      targetType: "support_ticket",
      targetId: ticketId,
      ip: getClientIP(request),
    });
    return getAdminSupportTicket(ticketId);
  },
);
