/** Market purchases/auras and the support inbox. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase, filterValue } from "../helpers/fake-supabase";

const db = createFakeSupabase();
const h = vi.hoisted(() => ({ events: [] as string[], invalidated: [] as string[], notifications: [] as unknown[] }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabaseClient: () => db.client }));
vi.mock("@/lib/supabase/server", () => ({ createServerSupabaseClient: async () => db.client }));
vi.mock("@/lib/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("@/lib/cache", () => ({
  cached: async (_k: string, _t: number, load: () => Promise<unknown>) => load(),
}));
vi.mock("@/lib/events/emit", () => ({ emitDomainEvent: (e: { type: string }) => h.events.push(e.type) }));
vi.mock("@/lib/cache/invalidate", () => ({
  invalidateSessionSliceCaches: async (id: string) => void h.invalidated.push(id),
}));
vi.mock("@/lib/auth/admin-access", () => ({ resolveIsHubAdmin: async (id: string) => id !== "left-the-team" }));
vi.mock("@/lib/services/notifications.service", () => ({
  createNotification: async (n: unknown) => void h.notifications.push(n),
}));

import { applyMarketAura, getMarketState, purchaseMarketItem } from "@/lib/services/market.service";
import {
  getAdminSupportTicket,
  getOrCreateUserTicket,
  getUserSupportTicket,
  listAdminSupportTickets,
  sendAdminSupportReply,
  sendUserSupportMessage,
  setSupportTicketStatus,
} from "@/lib/services/support.service";

const fail = { data: null, error: { message: "boom", code: "XX000" } };

beforeEach(() => {
  db.reset();
  h.events.length = 0;
  h.invalidated.length = 0;
  h.notifications.length = 0;
});

describe("market", () => {
  it("marks owned items and the active aura", async () => {
    db.queue("market_items:select", {
      data: [
        { id: "fire", name_key: "m.fire", price: 50, color_hex: "#f00", sort_order: 1 },
        { id: "ice", name_key: "m.ice", price: 80, color_hex: "#0ff", sort_order: 2 },
      ],
      error: null,
    });
    db.queue("user_market_inventory:select", { data: [{ item_id: "ice" }], error: null });
    db.queue("user_kai_state:select", { data: { active_aura: "ice" }, error: null });

    const state = await getMarketState("u1");
    expect(state.items.map((i) => [i.id, i.owned])).toEqual([["fire", false], ["ice", true]]);
    expect(state).toMatchObject({ activeAura: "ice", ownedIds: ["ice"] });
  });

  it("defaults the aura and fails on each read error", async () => {
    expect((await getMarketState("u1")).activeAura).toBe("default");
    db.queue("market_items:select", fail);
    await expect(getMarketState("u1")).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
    db.reset();
    db.queue("user_market_inventory:select", fail);
    await expect(getMarketState("u1")).rejects.toThrow(/inventory/);
    db.reset();
    db.queue("user_kai_state:select", fail);
    await expect(getMarketState("u1")).rejects.toThrow(/Kai/);
  });

  it("purchases idempotently and invalidates the session caches", async () => {
    db.queue("rpc:purchase_market_item", { data: { balance: 20, item_id: "fire", active_aura: "fire" }, error: null });
    expect(await purchaseMarketItem("u1", "fire")).toEqual({ balance: 20, itemId: "fire", activeAura: "fire" });
    expect(db.callsTo("purchase_market_item")[0]!.payload).toMatchObject({ p_idempotency_key: "market:u1:fire" });
    expect(h.events).toEqual(["market.purchased"]);
    await Promise.resolve();
    expect(h.invalidated).toEqual(["u1"]);

    db.reset();
    db.queue("rpc:purchase_market_item", { data: {}, error: null });
    expect(await purchaseMarketItem("u1", "ice")).toEqual({ balance: 0, itemId: "ice", activeAura: "ice" });
  });

  it("maps purchase failures", async () => {
    db.queue("rpc:purchase_market_item", { data: null, error: { message: "insufficient gems", code: "P0001" } });
    await expect(purchaseMarketItem("u1", "fire")).rejects.toBeTruthy();
    db.reset();
    db.queue("rpc:purchase_market_item", { data: null, error: null });
    await expect(purchaseMarketItem("u1", "fire")).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
  });

  it("applies only owned auras (default is always allowed)", async () => {
    await expect(applyMarketAura("u1", "fire")).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await applyMarketAura("u1", "default")).toEqual({ activeAura: "default" });
    db.queue("user_market_inventory:select", { data: { item_id: "fire" }, error: null });
    db.queue("rpc:set_active_aura", { data: { active_aura: "fire" }, error: null });
    expect(await applyMarketAura("u1", "fire")).toEqual({ activeAura: "fire" });
    const owned = db.callsTo("user_market_inventory", "select").at(-1)!;
    expect(filterValue(owned, "eq", "user_id")).toBe("u1");
    db.reset();
    db.queue("user_market_inventory:select", { data: { item_id: "fire" }, error: null });
    db.queue("rpc:set_active_aura", { data: null, error: { message: "nope", code: "XX000" } });
    await expect(applyMarketAura("u1", "fire")).rejects.toBeTruthy();
  });
});

describe("support (user side)", () => {
  const ticket = { id: "t1", subject: "Support request", status: "open", updated_at: "2026-12-01T00:00:00Z" };
  const message = { id: "m1", sender: "user", body: "hi", created_at: "2026-12-01T00:00:00Z" };

  it("returns an empty placeholder without creating a ticket", async () => {
    const t = await getUserSupportTicket("u1");
    expect(t).toMatchObject({ id: "", messages: [] });
    expect(db.callsTo("support_tickets", "insert")).toHaveLength(0);
  });

  it("loads the open ticket with its messages", async () => {
    db.queue("support_tickets:select", { data: [{ ...ticket, status: "weird" }], error: null });
    db.queue("support_messages:select", { data: [message], error: null });
    const t = await getUserSupportTicket("u1");
    expect(t).toMatchObject({ id: "t1", status: "open", messages: [{ id: "m1", createdAt: message.created_at }] });
  });

  it("fails on read errors", async () => {
    db.queue("support_tickets:select", fail);
    await expect(getUserSupportTicket("u1")).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
    db.reset();
    db.queue("support_tickets:select", { data: [ticket], error: null });
    db.queue("support_messages:select", fail);
    await expect(getUserSupportTicket("u1")).rejects.toThrow(/messages/);
  });

  it("creates a ticket on first message and stores the trimmed text", async () => {
    db.queue("support_tickets:select", { data: [], error: null }, { data: [ticket], error: null });
    db.queue("support_tickets:insert", { data: ticket, error: null });
    db.queue("support_messages:select", { data: [message], error: null });
    const t = await sendUserSupportMessage("u1", "  hi  ", { topic: "payment", client: "iPhone · Kaify · 1.0.4" });
    expect(db.callsTo("support_tickets", "insert")[0]!.payload).toEqual({
      user_id: "u1",
      subject: "payment · iPhone · Kaify · 1.0.4",
    });
    expect(db.callsTo("support_messages", "insert")[0]!.payload).toEqual({ ticket_id: "t1", sender: "user", body: "hi" });
    expect(db.callsTo("support_tickets", "update")).toHaveLength(1);
    expect(t.messages).toHaveLength(1);
  });

  it("shows a closed conversation and opens it again when the member writes", async () => {
    db.queue("support_tickets:select", { data: [{ ...ticket, status: "closed" }], error: null });
    db.queue("support_messages:select", { data: [message], error: null });
    expect((await getUserSupportTicket("u1")).status).toBe("closed");
    db.reset();
    db.queue("support_tickets:select", { data: [{ ...ticket, status: "closed" }], error: null }, { data: [ticket], error: null });
    db.queue("support_messages:select", { data: [message], error: null }, { data: [message], error: null });
    await sendUserSupportMessage("u1", "again");
    expect(db.callsTo("support_tickets", "insert")).toHaveLength(0);
    expect(db.callsTo("support_tickets", "update")[0]!.payload).toMatchObject({ status: "open" });
  });

  it("rings the support team without the message itself", async () => {
    db.queue("support_tickets:select", { data: [ticket], error: null }, { data: [ticket], error: null });
    db.queue("profiles:select", (call) =>
      filterValue(call, "eq", "role") === "admin"
        ? { data: [{ id: "boss" }, { id: "left-the-team" }], error: null }
        : { data: { display_name: "Ada" }, error: null },
      (call) =>
        filterValue(call, "eq", "role") === "admin"
          ? { data: [{ id: "boss" }, { id: "left-the-team" }], error: null }
          : { data: { display_name: "Ada" }, error: null });
    await sendUserSupportMessage("u1", "my knee hurts");
    expect(h.notifications).toEqual([
      expect.objectContaining({ userId: "boss", params: { name: "Ada" }, url: "/admin/support" }),
    ]);
    expect(JSON.stringify(h.notifications)).not.toContain("knee");
  });

  it("rejects empty messages and reports write failures", async () => {
    await expect(sendUserSupportMessage("u1", "   ")).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    db.queue("support_tickets:insert", fail);
    await expect(getOrCreateUserTicket("u1")).rejects.toThrow(/create/);
    db.reset();
    db.queue("support_tickets:select", { data: [ticket], error: null });
    db.queue("support_messages:insert", fail);
    await expect(sendUserSupportMessage("u1", "x")).rejects.toThrow(/send/);
  });
});

describe("support (admin side)", () => {
  it("uses the inbox RPC when it returns rows", async () => {
    db.queue("rpc:admin_list_support_inbox", {
      data: [{ id: "t1", user_id: "u1", user_name: " ", subject: "S", status: "open", updated_at: "x", last_message: "" }],
      error: null,
    });
    const list = await listAdminSupportTickets();
    expect(list[0]).toMatchObject({ userName: "User", topic: "other", userEmail: null, waiting: true });
  });

  it("puts who waits first, the longest wait on top, and closed talks last", async () => {
    const row = (id: string, updated_at: string, last_sender: string, status = "open") => ({
      id, user_id: id, user_name: id, subject: "app · Android · Kaify", status, updated_at, last_message: "x", last_sender,
    });
    db.queue("rpc:admin_list_support_inbox", {
      data: [
        row("closed", "2026-12-05", "user", "closed"),
        row("answered", "2026-12-04", "admin"),
        row("new", "2026-12-03", "user"),
        row("old", "2026-12-01", "user"),
      ],
      error: null,
    });
    const list = await listAdminSupportTickets();
    expect(list.map((x) => x.id)).toEqual(["old", "new", "answered", "closed"]);
    expect(list[0]).toMatchObject({ waiting: true, topic: "app", client: "Android · Kaify" });
  });

  it("answers Premium members first, as the pricing page says", async () => {
    const row = (id: string, updated_at: string, last_sender = "user") => ({
      id, user_id: id, user_name: id, subject: "app · Android · Kaify", status: "open", updated_at, last_message: "x", last_sender,
    });
    db.queue("rpc:admin_list_support_inbox", {
      data: [row("p-answered", "2026-12-06", "admin"), row("p-new", "2026-12-05"), row("p-old", "2026-12-04"), row("essential", "2026-12-01")],
      error: null,
    });
    db.queue("profiles:select", (call) => {
      expect(filterValue(call, "eq", "tier")).toBe("premium_max");
      return { data: [{ id: "p-new" }, { id: "p-old" }, { id: "p-answered" }], error: null };
    });
    const list = await listAdminSupportTickets();
    expect(list.map((x) => x.id)).toEqual(["p-old", "p-new", "essential", "p-answered"]);
    expect(list.map((x) => x.premium)).toEqual([true, true, false, true]);
  });

  it("asks who wrote last itself while the database function does not say it", async () => {
    db.queue("rpc:admin_list_support_inbox", {
      data: [{ id: "t1", user_id: "u1", user_name: "A", subject: "S", status: "open", updated_at: "x", last_message: "m" }],
      error: null,
    });
    db.queue("support_messages:select", { data: { ticket_id: "t1", body: "m", sender: "user" }, error: null });
    expect((await listAdminSupportTickets())[0]!.waiting).toBe(true);
  });

  it("closes and reopens a conversation", async () => {
    db.queue("support_tickets:update", { data: { id: "t1" }, error: null });
    await setSupportTicketStatus("t1", "closed");
    expect(db.callsTo("support_tickets", "update")[0]!.payload).toEqual({ status: "closed" });
    db.reset();
    db.queue("support_tickets:update", { data: null, error: null });
    await expect(setSupportTicketStatus("nope", "open")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("falls back to the tables, preferring tickets with messages", async () => {
    db.queue("rpc:admin_list_support_inbox", fail);
    db.queue("support_tickets:select", {
      data: [
        { id: "t1", user_id: "u1", subject: "A", status: "open", updated_at: "1" },
        { id: "t2", user_id: "u2", subject: "B", status: "open", updated_at: "2" },
      ],
      error: null,
    });
    db.queue("profiles:select", { data: [{ id: "u1", display_name: " Ada " }], error: null });
    db.queue("support_messages:select", (call) =>
      filterValue(call, "eq", "ticket_id") === "t1"
        ? { data: { ticket_id: "t1", body: "help" }, error: null }
        : { data: null, error: { message: "x" } },
    );
    const list = await listAdminSupportTickets();
    expect(list).toEqual([
      expect.objectContaining({ id: "t1", userName: "Ada", lastMessage: "help" }),
    ]);
  });

  it("lists tickets without messages, and fails if tickets cannot be read", async () => {
    db.queue("support_tickets:select", { data: [{ id: "t3", user_id: "u3", subject: "C", status: "open", updated_at: "3" }], error: null });
    db.queue("profiles:select", fail);
    expect(await listAdminSupportTickets()).toEqual([expect.objectContaining({ id: "t3", userName: "User", lastMessage: "" })]);
    db.reset();
    expect(await listAdminSupportTickets()).toEqual([]);
    db.queue("support_tickets:select", fail);
    await expect(listAdminSupportTickets()).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
  });

  it("opens one ticket with the user's email and profile", async () => {
    await expect(getAdminSupportTicket("nope")).rejects.toMatchObject({ code: "NOT_FOUND" });
    db.setAuthUser("u1", "ada@example.com");
    db.queue("support_tickets:select", { data: { id: "t1", user_id: "u1", subject: "S", status: "open", updated_at: "1" }, error: null });
    db.queue("support_messages:select", { data: [{ id: "m1", sender: "user", body: "last", created_at: "1" }], error: null });
    const out = await getAdminSupportTicket("t1");
    expect(out.ticket).toMatchObject({ userEmail: "ada@example.com", userName: "User", lastMessage: "last" });
    expect(out.member).toBeNull();
    expect(out.quickReplies.checking).toContain("User");
    const read = db.callsTo("profiles", "select").at(-1)!;
    // The person answering never sees health notes, weight or age.
    expect(read.columns).not.toMatch(/\*|health|allerg|weight|birth/);
  });

  it("replies, reopens the ticket and notifies the user with a short preview", async () => {
    await expect(sendAdminSupportReply("t1", " ")).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(sendAdminSupportReply("t1", "hi")).rejects.toMatchObject({ code: "NOT_FOUND" });
    db.queue("support_tickets:select", { data: { user_id: "u1" }, error: null });
    await sendAdminSupportReply("t1", "x".repeat(200));
    expect(db.callsTo("support_tickets", "update")[0]!.payload).toMatchObject({ status: "open" });
    const n = h.notifications[0] as { userId: string; params: { preview: string } };
    expect(n.userId).toBe("u1");
    expect(n.params.preview).toHaveLength(118);
    db.queue("support_messages:insert", fail);
    await expect(sendAdminSupportReply("t1", "hi")).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
  });
});
