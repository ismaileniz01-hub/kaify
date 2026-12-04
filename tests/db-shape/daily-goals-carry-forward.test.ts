/**
 * K-006: the first write of a new day created the analytics_daily row with the
 * table defaults (2100 kcal / 150 g protein / 2.5 L / 5 workouts), so a user's
 * personal goals were lost from day two onwards. A new day must start from the
 * user's most recent goals.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  K011_LEGACY_BEFORE,
  SHAPES,
  bootSupabaseLike,
  createAuthUser,
  type ShapeDb,
} from "./helpers/pglite-supabase";

const USER = "40000000-0000-4000-8000-000000000006";
const FRESH = "40000000-0000-4000-8000-000000000007";

const GOALS = {
  calorie_goal: 1420,
  protein_goal_g: 110,
  carbs_goal_g: 140,
  fat_goal_g: 48,
  water_goal_liters: 3.2,
  workouts_target: 3,
};

type GoalRow = {
  calorie_goal: number;
  protein_goal_g: number;
  carbs_goal_g: number;
  fat_goal_g: number;
  water_goal_liters: string;
  workouts_target: number;
  maintenance_calorie_goal: number | null;
};

describe.each(SHAPES)("daily goals carry forward on the $name shape (K-006)", ({ legacy }) => {
  let s: ShapeDb;

  const goalsOn = async (user: string, date: string) =>
    (
      await s.db.query<GoalRow>(
        `select calorie_goal, protein_goal_g, carbs_goal_g, fat_goal_g, water_goal_liters::text,
                workouts_target, maintenance_calorie_goal
           from public.analytics_daily where user_id = $1 and entry_date = $2`,
        [user, date],
      )
    ).rows[0];

  const expectPersonalGoals = (row: GoalRow | undefined) => {
    expect(row).toBeDefined();
    expect(row!.calorie_goal).toBe(GOALS.calorie_goal);
    expect(row!.protein_goal_g).toBe(GOALS.protein_goal_g);
    expect(row!.carbs_goal_g).toBe(GOALS.carbs_goal_g);
    expect(row!.fat_goal_g).toBe(GOALS.fat_goal_g);
    expect(Number(row!.water_goal_liters)).toBe(GOALS.water_goal_liters);
    expect(row!.workouts_target).toBe(GOALS.workouts_target);
    expect(row!.maintenance_calorie_goal).toBe(1900);
  };

  beforeAll(async () => {
    s = await bootSupabaseLike({ legacy, legacyBefore: K011_LEGACY_BEFORE });
    await createAuthUser(s.db, USER, "k006@db-shape.test");
    await createAuthUser(s.db, FRESH, "k006-fresh@db-shape.test");
    // Day 1: personal goals (what onboarding / a goal change writes).
    await s.db.query("select public.upsert_analytics_daily($1, '2026-12-01', $2::jsonb)", [
      USER,
      JSON.stringify(GOALS),
    ]);
    await s.db.query(
      "update public.analytics_daily set maintenance_calorie_goal = 1900 where user_id = $1",
      [USER],
    );
  }, 60_000);

  afterAll(async () => {
    await s?.db.close();
  });

  it("boots every migration", () => {
    expect(s.failed).toEqual([]);
  });

  it("first meal of a new day keeps the personal goals", async () => {
    await s.db.query("select public.increment_analytics_meals($1, '2026-12-02', 500, 30, 50, 10)", [USER]);
    expectPersonalGoals(await goalsOn(USER, "2026-12-02"));
  });

  it("first workout of a new day keeps the personal goals", async () => {
    await s.db.query("select public.increment_analytics_workouts($1, '2026-12-03')", [USER]);
    expectPersonalGoals(await goalsOn(USER, "2026-12-03"));
  });

  it("first water / weight patch of a new day keeps the personal goals", async () => {
    await s.db.query(
      "select public.upsert_analytics_daily($1, '2026-12-05', '{\"water_liters\": 0.5}'::jsonb)",
      [USER],
    );
    expectPersonalGoals(await goalsOn(USER, "2026-12-05"));
  });

  it("a patch that sets goals still wins over the carried values", async () => {
    await s.db.query(
      "select public.upsert_analytics_daily($1, '2026-12-06', '{\"calorie_goal\": 1600}'::jsonb)",
      [USER],
    );
    const row = await goalsOn(USER, "2026-12-06");
    expect(row!.calorie_goal).toBe(1600);
    expect(row!.protein_goal_g).toBe(GOALS.protein_goal_g);
  });

  it("an existing day row is not overwritten", async () => {
    await s.db.query("select public.increment_analytics_meals($1, '2026-12-06', 100, 0, 0, 0)", [USER]);
    expect((await goalsOn(USER, "2026-12-06"))!.calorie_goal).toBe(1600);
  });

  it("a backdated row takes the goals in force on that date, not later ones", async () => {
    await s.db.query("select public.increment_analytics_workouts($1, '2026-12-04')", [USER]);
    expectPersonalGoals(await goalsOn(USER, "2026-12-04"));
  });

  it("a user with no history still gets the table defaults", async () => {
    await s.db.query("select public.increment_analytics_workouts($1, '2026-12-02')", [FRESH]);
    const row = await goalsOn(FRESH, "2026-12-02");
    expect(row!.calorie_goal).toBe(2100);
    expect(row!.workouts_target).toBe(5);
  });
});
