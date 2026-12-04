/**
 * K-042: user_streaks.current_streak is only reset at the next check-in, so a
 * user who stopped checking in stayed on the leaderboard forever. The country
 * board (anon-callable) also counted every check-in row in gem_ledger on each
 * call. Boards now count only live streaks (check-in within two days).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  K011_LEGACY_BEFORE,
  SHAPES,
  bootSupabaseLike,
  createAuthUser,
  type ShapeDb,
} from "./helpers/pglite-supabase";
import { makeFakeSupabaseClient } from "./helpers/fake-supabase-client";

const ACTIVE = "40000000-0000-4000-8000-000000000421";
const GONE = "40000000-0000-4000-8000-000000000422";

describe.each(SHAPES)("leaderboards count live streaks on the $name shape (K-042)", ({ legacy }) => {
  let s: ShapeDb;

  const streak = (uid: string, current: number, daysAgo: number) =>
    s.db.query(
      `insert into public.user_streaks (user_id, current_streak, longest_streak, last_check_in_date)
       values ($1, $2, $2, (now() at time zone 'utc')::date - $3::int)
       on conflict (user_id) do update
         set current_streak = excluded.current_streak,
             longest_streak = excluded.longest_streak,
             last_check_in_date = excluded.last_check_in_date`,
      [uid, current, daysAgo],
    );

  beforeAll(async () => {
    s = await bootSupabaseLike({ legacy, legacyBefore: K011_LEGACY_BEFORE });
    await createAuthUser(s.db, ACTIVE, "k042-active@db-shape.test");
    await createAuthUser(s.db, GONE, "k042-gone@db-shape.test");
    await s.db.exec(`
      begin;
      select set_config('app.guard_bypass', 'on', true);
      update public.profiles set country_code = 'TR' where id = '${ACTIVE}';
      update public.profiles set country_code = 'DE' where id = '${GONE}';
      commit;
    `);
    await streak(ACTIVE, 5, 0);
    // Stopped three weeks ago at a 90-day streak.
    await streak(GONE, 90, 21);
  }, 60_000);

  afterAll(async () => {
    await s?.db.close();
  });

  it("boots every migration", () => {
    expect(s.failed).toEqual([]);
  });

  it("the global board drops an abandoned streak", async () => {
    const admin = makeFakeSupabaseClient(s.db, { role: "service_role" });
    const { data, error } = await admin.rpc("get_global_leaderboard", { p_limit: 50, p_offset: 0 });
    expect(error).toBeNull();
    const ids = (data as Array<{ user_id: string }>).map((r) => r.user_id);
    expect(ids).toContain(ACTIVE);
    expect(ids).not.toContain(GONE);
  });

  it("an abandoned user has no rank and a 0 streak", async () => {
    const gone = makeFakeSupabaseClient(s.db, { role: "authenticated", uid: GONE });
    const { data } = await gone.rpc("get_user_rank", {});
    expect((data as { rank: number | null }).rank).toBeNull();
    expect((data as { current_streak: number }).current_streak).toBe(0);
    const active = makeFakeSupabaseClient(s.db, { role: "authenticated", uid: ACTIVE });
    const mine = await active.rpc("get_user_rank", {});
    expect((mine.data as { rank: number }).rank).toBe(1);
  });

  it("the anon country board counts live streaks only", async () => {
    const anon = makeFakeSupabaseClient(s.db, { role: "anon" });
    const { data, error } = await anon.rpc("get_country_leaderboard", { p_limit: 10 });
    expect(error).toBeNull();
    const rows = data as Array<{ country_code: string; total_streak: number; user_count: number }>;
    expect(rows.map((r) => r.country_code)).toEqual(["TR"]);
    expect(Number(rows[0]!.total_streak)).toBe(5);
  });
});
