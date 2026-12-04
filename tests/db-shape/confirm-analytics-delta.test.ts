/**
 * K-024: confirmation cards stored an absolute total computed when the card was
 * shown. Two open water cards (0.3 L then 0.5 L) ended at 0.5 L, and a card
 * confirmed after midnight wrote yesterday's total onto today. Cards now carry
 * a delta that confirm_analytics_pending adds on the day the card was created.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  K011_LEGACY_BEFORE,
  SHAPES,
  bootSupabaseLike,
  createAuthUser,
  type ShapeDb,
} from "./helpers/pglite-supabase";

const USER = "40000000-0000-4000-8000-000000000024";

describe.each(SHAPES)("analytics confirmation deltas on the $name shape (K-024)", ({ legacy }) => {
  let s: ShapeDb;

  const card = async (payload: unknown, createdAgo = "1 minute") =>
    (
      await s.db.query<{ id: string }>(
        `insert into public.analytics_pending_confirmations (user_id, coach_id, source, payload, status, created_at)
         values ($1, 'maya', 'chat', $2::jsonb, 'pending', now() - $3::interval) returning id`,
        [USER, JSON.stringify(payload), createdAgo],
      )
    ).rows[0]!.id;

  const confirm = (id: string) =>
    s.db.query("select public.confirm_analytics_pending($1, $2)", [USER, id]);

  const day = async (offsetDays: number) =>
    (
      await s.db.query<{ water: string; workouts: string; burned: number }>(
        `select water_liters::text as water, workouts_completed::text as workouts, calories_burned as burned
           from public.analytics_daily
          where user_id = $1 and entry_date = (timezone('UTC', now()))::date - $2::int`,
        [USER, offsetDays],
      )
    ).rows[0];

  beforeAll(async () => {
    s = await bootSupabaseLike({ legacy, legacyBefore: K011_LEGACY_BEFORE });
    await createAuthUser(s.db, USER, "k024@db-shape.test");
  }, 60_000);

  afterAll(async () => {
    await s?.db.close();
  });

  it("two open water cards add up instead of the last one winning", async () => {
    const a = await card({ summary: "0.3L water", delta: { waterLiters: 0.3 } });
    const b = await card({ summary: "0.5L water", delta: { waterLiters: 0.5 } });
    await confirm(a);
    await confirm(b);
    expect(Number((await day(0))!.water)).toBeCloseTo(0.8, 2);
  });

  it("a workout card adds one workout and its burn", async () => {
    await confirm(await card({ summary: "1 workout", delta: { workoutsCompleted: 1, caloriesBurned: 300 } }));
    await confirm(await card({ summary: "1 workout", delta: { workoutsCompleted: 1, caloriesBurned: 250 } }));
    const row = (await day(0))!;
    expect(Number(row.workouts)).toBe(2);
    expect(row.burned).toBe(550);
  });

  it("a card from yesterday lands on yesterday, not today", async () => {
    const before = Number((await day(0))!.water);
    await confirm(await card({ summary: "1L water", delta: { waterLiters: 1 } }, "1 day"));
    expect(Number((await day(1))!.water)).toBeCloseTo(1, 2);
    expect(Number((await day(0))!.water)).toBeCloseTo(before, 2);
  });

  it("a delta card never also SETs the same field from its patch", async () => {
    const before = Number((await day(0))!.water);
    await confirm(
      await card({ summary: "0.25L water", delta: { waterLiters: 0.25 }, patch: { waterLiters: 0.25 } }),
    );
    expect(Number((await day(0))!.water)).toBeCloseTo(before + 0.25, 2);
  });

  it("an old card without a delta keeps the previous absolute behaviour", async () => {
    await confirm(await card({ summary: "water", patch: { waterLiters: 2 } }));
    expect(Number((await day(0))!.water)).toBeCloseTo(2, 2);
  });
});
