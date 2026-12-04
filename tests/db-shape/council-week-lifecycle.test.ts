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
    completeText: async () => {
      h.modelCalls += 1;
      if (h.modelFails) throw new Error("provider down");
      return {
        content: JSON.stringify({
          data: {
            speakers: [{ coach: "kai", message: "Bu haftanın toplantısına hoş geldin!" }],
            await_user: true,
          },
        }),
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
});
