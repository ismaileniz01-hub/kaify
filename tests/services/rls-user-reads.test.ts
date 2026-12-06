/**
 * K-055: user-scoped reads on the request path go through the RLS client, so
 * the production policies (verified 2026-12-06: own-row SELECT on
 * chat_messages, profiles, consent_records, consent_revocations,
 * support_tickets, support_messages) are a second line of defence.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase } from "../helpers/fake-supabase";

const rls = createFakeSupabase();
const admin = createFakeSupabase();
vi.mock("@/lib/supabase/server", () => ({ createServerSupabaseClient: async () => rls.client }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabaseClient: () => admin.client }));
vi.mock("@/lib/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("@/lib/kaios/council/turns", () => ({ runCouncilTurn: vi.fn() }));
vi.mock("@/lib/services/notifications.service", () => ({ createNotification: vi.fn() }));

import { getHistory } from "@/lib/services/chat.service";
import { assertTeamChatUnlocked, getTeamChatHistory } from "@/lib/services/team-chat.service";
import { getConsentStatus } from "@/lib/services/consent.service";
import { getAdminSupportTicket, getUserSupportTicket } from "@/lib/services/support.service";

const tables = (db: typeof rls) => [...new Set(db.calls.map((c) => c.table))].sort();

beforeEach(() => {
  rls.reset();
  admin.reset();
});

describe("K-055: request-path reads use RLS", () => {
  it("chat history", async () => {
    await getHistory({ userId: "u1", coachId: "kai" });
    expect(tables(rls)).toEqual(["chat_messages"]);
    expect(admin.calls).toEqual([]);
  });

  it("team chat history and unlock check", async () => {
    rls.queue("profiles:select", { data: { team_chat_unlocked: true, tier: "pro" }, error: null });
    await getTeamChatHistory("u1");
    await assertTeamChatUnlocked("u1");
    expect(tables(rls)).toEqual(["chat_messages", "profiles"]);
    expect(admin.calls).toEqual([]);
  });

  it("consent status", async () => {
    await getConsentStatus("u1");
    expect(tables(rls)).toEqual(["consent_records"]);
    expect(admin.calls).toEqual([]);
  });

  it("the user's own support ticket", async () => {
    rls.queue("support_tickets:select", { data: [{ id: "t1", subject: "S", status: "open", updated_at: "1" }], error: null });
    await getUserSupportTicket("u1");
    expect(tables(rls)).toEqual(["support_messages", "support_tickets"]);
    expect(admin.calls).toEqual([]);
  });

  it("the admin inbox still reads another user's ticket with the service role", async () => {
    admin.queue("support_tickets:select", { data: { id: "t1", user_id: "u2", subject: "S", status: "open", updated_at: "1" }, error: null });
    await getAdminSupportTicket("t1");
    expect(tables(admin)).toEqual(["profiles", "support_messages", "support_tickets"]);
    expect(rls.calls).toEqual([]);
  });
});
