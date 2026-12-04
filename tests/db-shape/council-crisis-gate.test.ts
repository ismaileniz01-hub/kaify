/**
 * K-008: a crisis message in the team (council) thread went straight to the
 * model with no safety gate. It must get the fixed safety reply, be stored,
 * and never reach the model or the token quota.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { bootSupabaseLike, createAuthUser, type ShapeDb } from "./helpers/pglite-supabase";
import { makeFakeSupabaseClient, type FakeSupabaseClient } from "./helpers/fake-supabase-client";

const h = vi.hoisted(() => ({
  admin: null as unknown,
  modelCalls: 0,
  quotaCalls: 0,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabaseClient: () => h.admin }));
vi.mock("@/lib/billing/team-chat-access", () => ({ canUseTeamChat: () => true }));
vi.mock("@/lib/services/analytics.service", () => ({ getAnalyticsBundle: async () => ({}) }));
vi.mock("@/lib/services/streak-status.service", () => ({ getStreakStatus: async () => ({}) }));
vi.mock("@/lib/kaios/context/coach-snapshot", () => ({ loadCrossCoachSnapshot: async () => "" }));
vi.mock("@/lib/ai/model-router", () => ({
  ModelRouter: new Proxy(
    {},
    {
      get: () => () => {
        h.modelCalls += 1;
        throw new Error("model must not be called for a crisis message");
      },
    },
  ),
}));
vi.mock("@/lib/ai/quota-guard", async (orig) => {
  const real = (await orig()) as Record<string, unknown>;
  const count = () => {
    h.quotaCalls += 1;
    return Promise.resolve({ ok: true });
  };
  return { ...real, reserveQuota: count, settleQuota: count, refundQuota: count, peekQuota: count };
});

import { runCouncilTurn } from "@/lib/kaios/council/turns";

const USER = "40000000-0000-4000-8000-000000000081";

describe("team chat crisis gate (K-008)", () => {
  let s: ShapeDb;
  let admin: FakeSupabaseClient;

  beforeAll(async () => {
    s = await bootSupabaseLike();
    await createAuthUser(s.db, USER, "k008@db-shape.test");
    await s.db.query("update public.profiles set locale = 'tr' where id = $1", [USER]);
    // The weekly meeting has already started.
    await s.db.query(
      `insert into public.chat_messages (user_id, coach_id, thread_type, sender, message_type, content, locale)
       values ($1, 'kai', 'team', 'coach', 'team_meeting', 'Selam ekip!', 'tr')`,
      [USER],
    );
    admin = makeFakeSupabaseClient(s.db, { role: "service_role" });
  }, 60_000);

  beforeEach(() => {
    h.admin = admin;
    h.modelCalls = 0;
    h.quotaCalls = 0;
  });

  afterAll(async () => {
    await s?.db.close();
  });

  it("boots every migration", () => {
    expect(s.failed).toEqual([]);
  });

  it("answers a Turkish crisis message with the fixed safety reply, no model, no quota", async () => {
    const result = await runCouncilTurn({ userId: USER, userMessage: "Ölmek istiyorum artık" });

    expect(h.modelCalls).toBe(0);
    expect(h.quotaCalls).toBe(0);
    expect(result.awaitUser).toBe(true);
    expect(result.messages).toHaveLength(1);
    expect(result.messages[0]!.content).toContain("112");

    const rows = await s.db.query<{ sender: string; content: string }>(
      `select sender, content from public.chat_messages
        where user_id = $1 and thread_type = 'team' order by created_at, sender desc`,
      [USER],
    );
    const senders = rows.rows.map((r) => r.sender);
    expect(senders.filter((x) => x === "user")).toHaveLength(1);
    expect(rows.rows.find((r) => r.sender === "user")!.content).toBe("Ölmek istiyorum artık");
  });
});
