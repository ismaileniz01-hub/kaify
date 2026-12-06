/** In-app notifications: list, mark read, create (deduped), batch and broadcast. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase } from "../helpers/fake-supabase";

const db = createFakeSupabase();
const push = vi.hoisted(() => ({ sent: [] as { input: { userId: string; type: string }; locale?: string | null }[] }));
const events = vi.hoisted(() => ({ emitted: [] as { name: string; userId: string }[] }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabaseClient: () => db.client }));
vi.mock("@/lib/supabase/server", () => ({ createServerSupabaseClient: async () => db.client }));
vi.mock("@/lib/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("@/lib/services/push.service", () => ({
  pushNotification: async (input: { userId: string; type: string }, locale?: string | null) => {
    push.sent.push({ input, locale });
  },
}));
vi.mock("@/lib/events/product", () => ({
  emitProductEvent: (e: { name: string; userId: string }) => events.emitted.push(e),
  productEventIdempotencyKey: (parts: string[]) => parts.join(":"),
}));

import {
  broadcastSystemNotification,
  createNotification,
  createNotificationsBatch,
  emitCheckInNotifications,
  listNotifications,
  markNotificationsRead,
} from "@/lib/services/notifications.service";

const row = {
  id: "n1",
  type: "system",
  title: "Hi",
  body: "There",
  title_key: null,
  body_key: null,
  params: { a: 1 },
  read: false,
  created_at: "2026-12-01T00:00:00Z",
};

describe("notifications service", () => {
  beforeEach(() => {
    db.reset();
    push.sent = [];
    events.emitted = [];
  });

  it("lists recent notifications with the unread count", async () => {
    db.queue("notifications:select", { data: [row], error: null }, { data: null, error: null, count: 3 });
    expect(await listNotifications()).toEqual({
      items: [
        { id: "n1", type: "system", title: "Hi", body: "There", titleKey: null, bodyKey: null, params: { a: 1 }, read: false, createdAt: "2026-12-01T00:00:00Z" },
      ],
      unreadCount: 3,
    });
  });

  it("a list error becomes INTERNAL_ERROR", async () => {
    db.queue("notifications:select", { data: null, error: { message: "x" } });
    await expect(listNotifications()).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
  });

  it("marks the given ids (or all) read", async () => {
    db.queue("rpc:mark_notifications_read", { data: 2, error: null }, { data: null, error: null });
    expect(await markNotificationsRead(["a", "b"])).toBe(2);
    expect(await markNotificationsRead([])).toBe(0);
    expect(db.calls.map((c) => c.payload)).toEqual([{ p_ids: ["a", "b"] }, { p_ids: null }]);
    db.queue("rpc:mark_notifications_read", { data: null, error: { message: "x" } });
    db.reset();
    db.queue("rpc:mark_notifications_read", { data: null, error: { message: "x" } });
    await expect(markNotificationsRead()).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
  });

  it("a new notification is stored and mirrored to push; a dedup hit is not", async () => {
    db.queue("notifications:insert", { data: null, error: null }, { data: null, error: { message: "dup", code: "23505" } }, { data: null, error: { message: "other" } });
    const input = { userId: "u1", type: "system" as const, title: "T", dedupKey: "k" };
    await createNotification(input);
    await createNotification(input);
    await createNotification(input);
    await new Promise((r) => setTimeout(r, 0));
    expect(push.sent).toHaveLength(1);
    expect(db.callsTo("notifications", "insert")[0].payload).toMatchObject({ user_id: "u1", title: "T", body: null, dedup_key: "k" });
  });

  it("a batch pushes only inserted rows, in each user's locale", async () => {
    expect(await createNotificationsBatch([])).toBe(0);
    db.queue("notifications:upsert", {
      data: [
        { id: "n1", user_id: "u1", type: "system", title: "T", body: "B", title_key: null, body_key: null, params: null },
        { id: "n2", user_id: "u2", type: "system", title: "T", body: "B", title_key: null, body_key: null, params: null },
      ],
      error: null,
    });
    db.queue("profiles:select", { data: [{ id: "u1", locale: "tr" }], error: null });
    const inserted = await createNotificationsBatch([
      { userId: "u1", type: "system", title: "T", body: "B", dedupKey: "d" },
      { userId: "u2", type: "system", title: "T", body: "B", dedupKey: "d" },
      { userId: "u3", type: "system", title: "T", body: "B", dedupKey: "d" },
    ]);
    expect(inserted).toBe(2);
    expect(push.sent.map((p) => [p.input.userId, p.locale])).toEqual([["u1", "tr"], ["u2", null]]);
    expect(events.emitted.map((e) => e.userId)).toEqual(["u1", "u2"]);
    expect(db.callsTo("notifications", "upsert")[0].options).toEqual({ onConflict: "user_id,dedup_key", ignoreDuplicates: true });
  });

  it("a batch error inserts nothing", async () => {
    db.queue("notifications:upsert", { data: null, error: { message: "x" } });
    expect(await createNotificationsBatch([{ userId: "u1", type: "system", title: "T" }])).toBe(0);
  });

  it("a broadcast pages through profiles with one dedup key", async () => {
    const page = Array.from({ length: 250 }, (_, i) => ({ id: `u${i}` }));
    db.queue("profiles:select", { data: page, error: null }, { data: [{ id: "last" }], error: null }, { data: [], error: null });
    db.queue("notifications:upsert", { data: [], error: null });
    const result = await broadcastSystemNotification({ title: "News", body: "Body", broadcastId: " b1 " });
    expect(result).toEqual({ broadcastId: "b1", recipients: 251, inserted: 0 });
    const upserts = db.callsTo("notifications", "upsert");
    expect(upserts).toHaveLength(2);
    expect((upserts[1].payload as { dedup_key: string }[])[0].dedup_key).toBe("broadcast:b1");
  });

  it("a broadcast stops on a profile read error", async () => {
    db.queue("profiles:select", { data: null, error: { message: "x" } });
    await expect(broadcastSystemNotification({ title: "a", body: "b" })).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
  });

  it("a check-in emits level-up, freezie and milestone notifications once", async () => {
    await emitCheckInNotifications("u1", { alreadyCheckedIn: true } as never);
    expect(db.calls).toHaveLength(0);
    await emitCheckInNotifications("u1", {
      alreadyCheckedIn: false,
      kaiLevelUp: true,
      kaiUnlockedLevel: 3,
      freezieAwarded: true,
      freezieBalance: 2,
      checkedInDate: "2026-12-06",
      currentStreak: 30,
    } as never);
    expect(db.callsTo("notifications", "insert").map((c) => (c.payload as { dedup_key: string }).dedup_key)).toEqual([
      "kai_level_up:3",
      "freezie:2026-12-06",
      "milestone:30",
    ]);
  });
});
