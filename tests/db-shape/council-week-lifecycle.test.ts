/**
 * K-028: the team meeting could only ever run once. Any team_meeting message in
 * history counted as "already started", so from week two the opening only
 * replayed old messages. A provider failure after the week was claimed kept
 * the week locked, and history returned the OLDEST 80 messages.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { bootSupabaseLike, createAuthUser, type ShapeDb } from "./helpers/pglite-supabase";
import { makeFakeSupabaseClient, type FakeSupabaseClient } from "./helpers/fake-supabase-client";

const h = vi.hoisted(() => ({
  admin: null as unknown,
  modelCalls: 0,
  modelFails: false,
  prompts: [] as string[],
  answer: {
    speakers: [{ coach: "kai", message: "Bu haftanın toplantısına hoş geldin!" }],
    await_user: true,
  } as Record<string, unknown>,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabaseClient: () => h.admin }));
vi.mock("@/lib/billing/team-chat-access", () => ({ canUseTeamChat: () => true }));
vi.mock("@/lib/services/analytics.service", () => ({
  getAnalyticsBundle: async () => ({
    today: {
      workoutsCompleted: 0,
      workoutsTarget: 4,
      waterLiters: 1,
      caloriesConsumed: 900,
      calorieGoal: 2000,
      proteinG: 60,
    },
    weekWorkoutsCompleted: 2,
  }),
}));
vi.mock("@/lib/services/streak-status.service", () => ({ getStreakStatus: async () => ({ currentStreak: 9 }) }));
vi.mock("@/lib/kaios/context/coach-snapshot", () => ({ loadCrossCoachSnapshot: async () => "" }));
vi.mock("@/lib/ai/model-router", () => ({
  ModelRouter: {
    completeText: async (messages: { content: string }[]) => {
      h.modelCalls += 1;
      h.prompts.push(messages.map((m) => m.content).join("\n"));
      if (h.modelFails) throw new Error("provider down");
      return {
        content: JSON.stringify({ data: h.answer }),
        usage: { total_tokens: 100 },
      };
    },
  },
}));
vi.mock("@/lib/ai/quota-guard", async (orig) => {
  const real = (await orig()) as Record<string, unknown>;
  const ok = () => Promise.resolve({ ok: true });
  return { ...real, reserveQuota: ok, settleQuota: ok, refundQuota: ok, peekQuota: ok };
});

import { getTeamChatHistory, runCouncilTurn } from "@/lib/kaios/council/turns";
import { teamMeetingWeekKey } from "@/lib/team/meeting-week";

const USER = "40000000-0000-4000-8000-000000000028";

describe("team meeting week lifecycle (K-028)", () => {
  let s: ShapeDb;
  let admin: FakeSupabaseClient;

  const weekRows = async () =>
    (
      await s.db.query<{ n: number }>(
        "select count(*)::int as n from public.team_meeting_weeks where user_id = $1 and week_start = $2",
        [USER, teamMeetingWeekKey()],
      )
    ).rows[0]!.n;

  beforeAll(async () => {
    s = await bootSupabaseLike();
    await createAuthUser(s.db, USER, "k028@db-shape.test");
    await s.db.query("update public.profiles set locale = 'tr' where id = $1", [USER]);
    // A meeting from three weeks ago, with 90 older team messages.
    await s.db.query(
      `insert into public.chat_messages (user_id, coach_id, thread_type, sender, message_type, content, locale, created_at)
       select $1, 'kai', 'team', 'coach', 'team_meeting', 'old meeting ' || g, 'tr', now() - interval '21 days' + g * interval '1 second'
         from generate_series(1, 90) g`,
      [USER],
    );
    admin = makeFakeSupabaseClient(s.db, { role: "service_role" });
  }, 60_000);

  beforeEach(() => {
    h.admin = admin;
    h.modelCalls = 0;
    h.modelFails = false;
  });

  afterAll(async () => {
    await s?.db.close();
  });

  it("a provider failure releases this week's claim", async () => {
    h.modelFails = true;
    await expect(runCouncilTurn({ userId: USER })).rejects.toThrow();
    expect(h.modelCalls).toBe(1);
    expect(await weekRows()).toBe(0);
  });

  it("a meeting from an earlier week does not block this week's opening", async () => {
    const result = await runCouncilTurn({ userId: USER });
    expect(h.modelCalls).toBe(1);
    expect(result.messages.at(-1)?.content).toContain("hoş geldin");
    expect(await weekRows()).toBe(1);
  });

  it("history returns the newest messages, oldest first", async () => {
    const history = await getTeamChatHistory(USER);
    expect(history.length).toBeLessThanOrEqual(80);
    expect(history.at(-1)?.content).toContain("hoş geldin");
    const times = history.map((m) => new Date(m.createdAt).getTime());
    expect([...times].sort((x, y) => x - y)).toEqual(times);
  });

  it("opening again in the same week resumes instead of a second meeting", async () => {
    await runCouncilTurn({ userId: USER });
    expect(h.modelCalls).toBe(0);
  });

  it("the member answers, the whole team speaks and the meeting ends with a decision", async () => {
    h.prompts = [];
    h.answer = {
      speakers: [
        { coach: "alex", message: "İki antrenman tamam, üçüncüyü cumaya koyalım." },
        { coach: "maya", message: "Protein ortalaman hedefin altında, kahvaltıya yoğurt ekle." },
        { coach: "leo", message: "Tek hafta erken, iki hafta sonra fotoğrafla bakalım." },
        { coach: "kai", message: "Tamamdır, anlaştık." },
      ],
      await_user: false,
      decision: { summary: "Bu hafta uyku ve üç antrenman.", priorities: ["Cuma antrenman", "Kahvaltıda yoğurt", "23:00 uyku", "fazlası"] },
    };
    const result = await runCouncilTurn({ userId: USER, userMessage: "Hafta yorucuydu, az uyudum." });
    expect(h.prompts[0]).toContain("REVIEW");
    expect(result.decisionComplete).toBe(true);
    expect(result.messages.map((m) => m.coachId)).toEqual(["alex", "maya", "leo", "kai", "kai"]);

    // It comes back in the same order, after the member's own message, and the
    // decision is only in the encrypted text, never in the payload.
    const thread = (await getTeamChatHistory(USER)).slice(-6);
    expect(thread.map((m) => m.sender)).toEqual(["user", "coach", "coach", "coach", "coach", "coach"]);
    const last = thread.at(-1)!;
    expect((last.payload as { intent?: string }).intent).toBe("council_decision");
    expect(JSON.stringify(last.payload)).not.toContain("uyku");
    expect(last.content).toBe("Bu hafta uyku ve üç antrenman.\n• Cuma antrenman\n• Kahvaltıda yoğurt\n• 23:00 uyku");

    // After that the thread stays open for questions.
    h.answer = { speakers: [{ coach: "alex", message: "Cumartesi de olur." }], await_user: true, decision: null };
    const more = await runCouncilTurn({ userId: USER, userMessage: "Cuma olmazsa?" });
    expect(h.prompts[1]).toContain("CONTINUE");
    expect(more.decisionComplete).toBe(false);
    expect(more.messages).toHaveLength(1);
  });
});
