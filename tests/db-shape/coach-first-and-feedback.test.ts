/**
 * 20261222180000 on the real schema: rating a coach reply, and Kai writing
 * first at most once a week and only when every guard allows it.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { asRole, bootSupabaseLike, createAuthUser, type ShapeDb } from "./helpers/pglite-supabase";
import { makeFakeSupabaseClient } from "./helpers/fake-supabase-client";

const h = vi.hoisted(() => ({ admin: null as unknown, user: null as unknown, reply: "Sınav nasıl geçti, merak ettim!", consent: true, model: 0 }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabaseClient: () => h.admin }));
vi.mock("@/lib/supabase/server", () => ({ createServerSupabaseClient: async () => h.user }));
vi.mock("@/lib/services/push.service", () => ({ pushNotification: async () => {} }));
vi.mock("@/lib/services/consent.service", () => ({ hasActiveConsentAsService: async () => h.consent }));
vi.mock("@/lib/ai/model-router", () => ({
  ModelRouter: { completeText: async () => { h.model += 1; return { content: h.reply, usage: null }; } },
}));

import { rateCoachMessage } from "@/lib/services/chat-feedback.service";
import { sendCoachFirstMessages } from "@/lib/services/coach-first.service";

const USER = "40000000-0000-4000-8000-0000000000c1";
const OTHER = "40000000-0000-4000-8000-0000000000c2";
const REPLY = "60000000-0000-4000-8000-0000000000c1";
const EVENING = new Date("2026-12-17T15:20:00Z"); // 18:20 in Istanbul

/** PostgREST answers dates as text; PGlite answers Date objects. */
function asApi(db: ShapeDb["db"]): ShapeDb["db"] {
  const text = (rows: Record<string, unknown>[]) =>
    rows.map((row) => Object.fromEntries(Object.entries(row).map(([k, v]) =>
      [k, v instanceof Date ? (/_date$/.test(k) ? v.toISOString().slice(0, 10) : v.toISOString()) : v])));
  return new Proxy(db, {
    get(target, key) {
      const value = Reflect.get(target, key) as unknown;
      if (key !== "query") return typeof value === "function" ? value.bind(target) : value;
      return async (...args: Parameters<typeof db.query>) => {
        const result = await target.query(...args);
        return { ...result, rows: text(result.rows as Record<string, unknown>[]) };
      };
    },
  });
}

describe("coach feedback and first message", () => {
  let s: ShapeDb;
  type Admin = Parameters<typeof sendCoachFirstMessages>[0];
  const as = (uid: string) => { h.user = makeFakeSupabaseClient(asApi(s.db), { role: "authenticated", uid }); };
  const run = (at = EVENING) => sendCoachFirstMessages(h.admin as Admin, at);
  const q = async <T>(sql: string, args: unknown[] = []) => (await s.db.query(sql, args)).rows as T[];
  const kaiMessages = async () => (await q<{ n: number }>("select count(*)::int as n from chat_messages where user_id = $1 and coach_id = 'kai'", [USER]))[0]!.n;

  beforeAll(async () => {
    s = await bootSupabaseLike();
    h.admin = makeFakeSupabaseClient(asApi(s.db), { role: "service_role" });
    as(USER);
    await createAuthUser(s.db, USER, "first@db-shape.test");
    await createAuthUser(s.db, OTHER, "other@db-shape.test");
  }, 60_000);
  afterAll(async () => { await s?.db.close(); });

  beforeEach(async () => {
    h.reply = "Sınav nasıl geçti, merak ettim!"; h.consent = true; h.model = 0;
    await q("delete from notifications"); await q("delete from coach_memories"); await q("delete from chat_messages");
    // The profile guard only lets the app's own functions change these.
    await q("set session_replication_role = replica");
    await q("update profiles set timezone = 'Europe/Istanbul', locale = 'tr', birth_date = '1995-01-01' where id = $1", [USER]);
    await q("set session_replication_role = origin");
    await q("insert into user_settings (user_id) values ($1) on conflict (user_id) do update set notify_coach_first = true, quiet_hours_start = null, quiet_hours_end = null, daily_push_cap = 8", [USER]);
    await q("insert into coach_memories (user_id, kind, text, event_date, expires_at) values ($1, 'event', 'User has a maths exam', '2026-12-16', '2027-12-16')", [USER]);
    await q("insert into chat_messages (user_id, coach_id, thread_type, sender, message_type, content, created_at) values ($1, 'maya', 'direct', 'user', 'text', 'selam', '2026-12-15T10:00:00Z')", [USER]);
    await q("insert into chat_messages (id, user_id, coach_id, thread_type, sender, message_type, content, created_at) values ($1, $2, 'maya', 'direct', 'coach', 'text', 'Selam!', '2026-12-15T10:00:05Z')", [REPLY, USER]);
  });

  it("asks once, the evening after the event", async () => {
    expect(await run()).toBe(1);
    expect(await kaiMessages()).toBe(1);
    expect((await q<{ title_key: string }>("select title_key from notifications where user_id = $1", [USER]))[0]?.title_key).toBe("notif.coach_first.title");
    expect(await run()).toBe(0);
    expect(await kaiMessages()).toBe(1);
  });

  it.each<[string, string]>([
    ["the switch is off", "update user_settings set notify_coach_first = false"],
    ["quiet hours", "update user_settings set quiet_hours_start = 17, quiet_hours_end = 9"],
    ["the daily cap is zero", "update user_settings set daily_push_cap = 0"],
    ["under 18", "update profiles set birth_date = '2010-01-01'"],
    ["an unknown time zone", "update profiles set timezone = 'UTC'"],
    ["the event is today", "update coach_memories set event_date = '2026-12-17'"],
    ["the event is old", "update coach_memories set event_date = '2026-12-13'"],
    ["Kai already asked", "update coach_memories set followed_up_at = now()"],
    ["another coach was told in private", "update coach_memories set visibility = 'leo'"],
    ["they have been away for weeks", "update chat_messages set created_at = '2026-11-20'"],
    ["they talked to Kai since", "update chat_messages set coach_id = 'kai', created_at = '2026-12-17T08:00:00Z'"],
    ["Kai wrote this week", `insert into notifications (user_id, type, dedup_key, created_at) values ('${USER}', 'praise', 'coach_first:x', '2026-12-13T15:00:00Z')`],
  ])("stays quiet when %s", async (_why, sql) => {
    await q("set session_replication_role = replica");
    await q(sql);
    await q("set session_replication_role = origin");
    expect(await run()).toBe(0);
    expect(h.model).toBe(0);
  });

  it("stays quiet outside 18:00, without consent, and lets the chat ask when the model says no", async () => {
    expect(await run(new Date("2026-12-17T16:20:00Z"))).toBe(0);
    h.consent = false;
    expect(await run()).toBe(0);
    expect(h.model).toBe(0);
    h.consent = true; h.reply = "SKIP";
    expect(await run()).toBe(0);
    expect((await q<{ followed_up_at: string | null }>("select followed_up_at from coach_memories"))[0]?.followed_up_at).toBeNull();
  });

  it("saves a rating on the user's own coach reply only", async () => {
    expect(await rateCoachMessage({ messageId: REPLY, rating: -1, reason: "robotic" })).toEqual({ saved: true });
    expect((await q("select feedback, feedback_reason from chat_messages where id = $1", [REPLY]))[0]).toEqual({ feedback: -1, feedback_reason: "robotic" });
    await rateCoachMessage({ messageId: REPLY, rating: 1, reason: "robotic" });
    expect((await q("select feedback, feedback_reason from chat_messages where id = $1", [REPLY]))[0]).toEqual({ feedback: 1, feedback_reason: null });
    as(OTHER);
    await expect(rateCoachMessage({ messageId: REPLY, rating: 1 })).rejects.toThrow(/not found/i);
    as(USER);
    await expect(asRole(s.db, "authenticated", USER, () => s.db.query("update public.chat_messages set feedback = 1"))).rejects.toThrow(/permission denied/i);
  });

  // Last: the database before the migration.
  it("without the new columns nothing breaks and nothing is sent", async () => {
    await q("drop function public.rate_coach_message(uuid, smallint, text)");
    await q("alter table public.user_settings drop column notify_coach_first");
    await q("alter table public.chat_messages drop column feedback cascade, drop column feedback_reason cascade");
    expect(await run()).toBe(0);
    expect(h.model).toBe(0);
    expect(await rateCoachMessage({ messageId: REPLY, rating: 1 })).toEqual({ saved: false });
  });
});
