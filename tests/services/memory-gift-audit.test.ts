/** Coaching memory facts, pending gifts and the admin audit trail. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase, filterValue } from "../helpers/fake-supabase";

const db = createFakeSupabase();
const h = vi.hoisted(() => ({ completion: "- likes mornings" as string | Error, notified: [] as unknown[] }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabaseClient: () => db.client }));
vi.mock("@/lib/supabase/server", () => ({ createServerSupabaseClient: async () => db.client }));
vi.mock("@/lib/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("@/lib/ai/model-router", () => ({
  ModelRouter: {
    completeText: async () => {
      if (h.completion instanceof Error) throw h.completion;
      return { content: h.completion };
    },
  },
}));
vi.mock("@/lib/services/notifications.service", () => ({
  createNotification: async (n: unknown) => {
    h.notified.push(n);
  },
}));

import {
  bumpAndMaybeCondense,
  condenseMemory,
  getRecentMemories,
  persistUserMessageMemories,
} from "@/lib/services/memory.service";
import { claimPendingGift, createPendingGift, listPendingGiftsForUser } from "@/lib/services/pending-gift.service";
import { listAuditLog, recordAdminAction } from "@/lib/services/audit.service";

beforeEach(() => {
  db.reset();
  h.completion = "- likes mornings";
  h.notified = [];
});

describe("coaching memory", () => {
  it("stores a new keyed fact from a user message", async () => {
    const facts = await persistUserMessageMemories({ userId: "u1", coachId: "kai", userMessage: "brokoli sevmiyorum", sourceMessageId: "m1" });
    expect(facts).toEqual([{ key: "disliked_food", value: "brokoli" }]);
    const [insert] = db.callsTo("coaching_memory", "insert");
    expect(insert.payload).toEqual({
      user_id: "u1",
      coach_id: "kai",
      source_message_id: "m1",
      summary: "disliked_food: brokoli",
      key_facts: { disliked_food: "brokoli" },
      fact_key: "disliked_food",
    });
  });

  it("updates the existing row for the same fact key", async () => {
    db.queue("coaching_memory:select", { data: [{ id: "row1", summary: "x", key_facts: { disliked_food: "ispanak" } }], error: null });
    await persistUserMessageMemories({ userId: "u1", userMessage: "brokoli sevmiyorum" });
    const [update] = db.callsTo("coaching_memory", "update");
    expect(update.payload).toMatchObject({ summary: "disliked_food: brokoli", fact_key: "disliked_food" });
    expect(filterValue(update, "eq", "id")).toBe("row1");
  });

  it("retries the update without fact_key on an old schema (production lacks the column)", async () => {
    db.queue("coaching_memory:select", { data: [{ id: "row1", summary: "x", key_facts: { disliked_food: "ispanak" } }], error: null });
    db.queue("coaching_memory:update", { data: null, error: { message: "Could not find the 'fact_key' column of 'coaching_memory' in the schema cache", code: "PGRST204" } }, { data: null, error: null });
    await persistUserMessageMemories({ userId: "u1", userMessage: "brokoli sevmiyorum" });
    const updates = db.callsTo("coaching_memory", "update");
    expect(updates).toHaveLength(2);
    expect(updates[1].payload).toMatchObject({ summary: "disliked_food: brokoli" });
    expect(updates[1].payload).not.toHaveProperty("fact_key");
    expect(filterValue(updates[1], "eq", "id")).toBe("row1");
  });

  it("falls back to an insert without fact_key on an old schema", async () => {
    db.queue("coaching_memory:insert", { data: null, error: { message: "Could not find the 'fact_key' column (PGRST204)" } }, { data: null, error: null });
    await persistUserMessageMemories({ userId: "u1", userMessage: "haftada 4 gun gelebiliyorum" });
    const inserts = db.callsTo("coaching_memory", "insert");
    expect(inserts).toHaveLength(2);
    expect(inserts[1].payload).not.toHaveProperty("fact_key");
  });

  it("a duplicate or a read failure stores nothing more", async () => {
    db.queue("coaching_memory:insert", { data: null, error: { message: "dup", code: "23505" } });
    await persistUserMessageMemories({ userId: "u1", userMessage: "brokoli sevmiyorum" });
    expect(db.callsTo("coaching_memory", "insert")).toHaveLength(1);
    db.reset();
    db.queue("coaching_memory:select", { data: null, error: { message: "x" } });
    await persistUserMessageMemories({ userId: "u1", userMessage: "brokoli sevmiyorum" });
    expect(db.callsTo("coaching_memory", "insert")).toHaveLength(0);
    expect(await persistUserMessageMemories({ userId: "u1", userMessage: "tamam" })).toEqual([]);
    await bumpAndMaybeCondense({ userId: "u1", delta: 1 });
  });

  it("recent memories list keyed facts first", async () => {
    db.queue(
      "coaching_memory:select",
      { data: [{ summary: "injury: diz", created_at: "2", key_facts: { injury: "diz" } }], error: null },
      { data: [{ summary: "event", created_at: "1", key_facts: {} }], error: null },
    );
    expect(await getRecentMemories("u1")).toEqual([
      { summary: "injury: diz", createdAt: "2", factKey: "injury", keyFacts: { injury: "diz" } },
      { summary: "event", createdAt: "1", factKey: null, keyFacts: undefined },
    ]);
  });

  it("without the keyed filter, one mixed read is sorted keyed-first", async () => {
    db.queue(
      "coaching_memory:select",
      { data: null, error: { message: "operator does not exist" } },
      { data: null, error: null },
      { data: [{ summary: "event", created_at: "1", key_facts: null }, { summary: "goal: x", created_at: "0", key_facts: { goal: "x" } }], error: null },
    );
    expect((await getRecentMemories("u1", 5)).map((m) => m.summary)).toEqual(["goal: x", "event"]);
  });

  it("condensing stores an AI summary and resets the counter", async () => {
    db.queue("chat_messages:select", { data: [{ sender: "coach", content: "Hi", created_at: "2" }, { sender: "user", content: "I train mornings", created_at: "1" }], error: null });
    await condenseMemory({ userId: "u1", coachId: "kai" });
    expect(db.callsTo("coaching_memory", "insert")[0].payload).toMatchObject({ user_id: "u1", coach_id: "kai", summary: "- likes mornings" });
    expect(db.callsTo("user_coaching_state", "update")[0].payload).toEqual({ message_count_since_condense: 0 });
  });

  it("condensing with no messages only resets; an AI error stores nothing", async () => {
    await condenseMemory({ userId: "u1" });
    expect(db.callsTo("user_coaching_state", "update")).toHaveLength(1);
    db.reset();
    h.completion = new Error("provider down");
    db.queue("chat_messages:select", { data: [{ sender: "user", content: "x", created_at: "1" }], error: null });
    await condenseMemory({ userId: "u1" });
    expect(db.callsTo("coaching_memory", "insert")).toHaveLength(0);
  });
});

describe("pending gifts", () => {
  it("creating a gift notifies the user", async () => {
    db.queue("rpc:admin_create_pending_gift", { data: { id: "g1", rewardKind: "gems", amount: 50, reason: "sorry", createdAt: "t" }, error: null });
    const gift = await createPendingGift({ userId: "u1", rewardKind: "gems", amount: 50, reason: "sorry", grantedBy: "admin" });
    expect(gift).toEqual({ id: "g1", rewardKind: "gems", amount: 50, reason: "sorry", createdAt: "t" });
    expect(h.notified).toEqual([expect.objectContaining({ userId: "u1", dedupKey: "pending_gift:g1" })]);
  });

  it("create and claim errors are mapped", async () => {
    db.queue("rpc:admin_create_pending_gift", { data: null, error: null });
    await expect(createPendingGift({ userId: "u1", rewardKind: "gems", amount: 1, reason: "", grantedBy: "a" })).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
    db.queue("rpc:claim_pending_gift", { data: null, error: { code: "P0001", message: "gift not found" } });
    await expect(claimPendingGift("g1")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("lists unclaimed gifts and claims one", async () => {
    db.queue("pending_gifts:select", { data: [{ id: "g1", reward_kind: "freezie", amount: 1, reason: "r", created_at: "t" }], error: null });
    expect(await listPendingGiftsForUser()).toEqual([{ id: "g1", rewardKind: "freezie", amount: 1, reason: "r", createdAt: "t" }]);
    db.queue("rpc:claim_pending_gift", { data: { giftId: "g1", rewardKind: "freezie", amount: 1, gemBalance: 3, freezieBalance: 2 }, error: null });
    expect(await claimPendingGift("g1")).toEqual({ giftId: "g1", rewardKind: "freezie", amount: 1, gemBalance: 3, freezieBalance: 2 });
    db.reset();
    db.queue("pending_gifts:select", { data: null, error: { message: "x" } });
    await expect(listPendingGiftsForUser()).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
  });
});

describe("admin audit trail", () => {
  it("records an action and never throws on failure", async () => {
    await recordAdminAction({ adminId: "a1", action: "user.ban", targetType: "user", targetId: "u1", ip: "1.2.3.4" });
    expect(db.callsTo("admin_audit_log", "insert")[0].payload).toEqual({
      admin_id: "a1",
      action: "user.ban",
      target_type: "user",
      target_id: "u1",
      metadata: null,
      ip: "1.2.3.4",
    });
    db.queue("admin_audit_log:insert", { data: null, error: { message: "x" } });
    await expect(recordAdminAction({ adminId: "a1", action: "x" })).resolves.toBeUndefined();
  });

  it("lists entries with admin names", async () => {
    db.queue("admin_audit_log:select", {
      data: [
        { id: "1", admin_id: "admin-0001-xyz", action: "a", target_type: null, target_id: null, metadata: null, ip: null, created_at: "t" },
        { id: "2", admin_id: null, action: "b", target_type: null, target_id: null, metadata: null, ip: null, created_at: "t" },
      ],
      error: null,
    });
    const rows = await listAuditLog();
    expect(rows.map((r) => r.adminName)).toEqual(["admin-00", "system"]);
    db.queue("admin_audit_log:select", { data: null, error: { message: "x" } });
    db.reset();
    db.queue("admin_audit_log:select", { data: null, error: { message: "x" } });
    await expect(listAuditLog()).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
  });
});
