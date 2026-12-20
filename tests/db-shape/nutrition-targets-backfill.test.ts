/**
 * 20261220180000: the SQL copy of the nutrition formula must give exactly what
 * lib/nutrition/onboarding-recommendation.ts gives, with and without the
 * training term, and the backfill must change only app-set targets.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bootSupabaseLike, createAuthUser, type ShapeDb } from "./helpers/pglite-supabase";
import { recommendOnboardingNutrition } from "@/lib/nutrition/onboarding-recommendation";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const MIGRATION = readFileSync(
  join(process.cwd(), "supabase/migrations/20261220180000_nutrition_targets_training_backfill.sql"),
  "utf8",
);
const FUNCTION_SQL = MIGRATION.slice(MIGRATION.indexOf("create or replace function pg_temp.kaify_targets"), MIGRATION.indexOf("do $$"));
const BACKFILL_SQL = MIGRATION.slice(MIGRATION.indexOf("do $$"));

type Row = { maintenance: number; target: number; protein: number; carbs: number; fat: number };

describe("nutrition target backfill", () => {
  let s: ShapeDb;
  const today = new Date().toISOString().slice(0, 10);
  const asOf = new Date(`${today}T12:00:00.000Z`);

  beforeAll(async () => {
    s = await bootSupabaseLike();
    // The migration drops its helper at the end; load it again to compare.
    await s.db.exec(FUNCTION_SQL);
  }, 60_000);

  afterAll(async () => {
    await s?.db.close();
  });

  const sql = async (p: Parameters<typeof recommendOnboardingNutrition>[0], withTraining: boolean) =>
    (
      await s.db.query<Row>(
        "select * from pg_temp.kaify_targets($1, $2::date, $3, $4, $5, $6, $7, $8::date, $9, $10)",
        [p.gender, p.birthDate, p.heightCm, p.weightKg, p.activityLevel, p.trainingDaysPerWeek, p.primaryGoal, today, withTraining, p.experienceLevel ?? null],
      )
    ).rows[0];

  it("matches the TypeScript formula across goals, sexes, ages and training", async () => {
    const goals = ["lose_weight", "build_muscle", "recomposition", "stay_fit", "endurance"] as const;
    const genders = ["male", "female", "other"] as const;
    const people = [
      { birthDate: "1996-08-24", heightCm: 180, weightKg: 80, activityLevel: "sedentary" as const },
      { birthDate: "1988-02-10", heightCm: 165, weightKg: 62, activityLevel: "moderately_active" as const },
      { birthDate: "2010-05-05", heightCm: 170, weightKg: 58, activityLevel: "very_active" as const },
      { birthDate: "1999-11-30", heightCm: 175, weightKg: 52, activityLevel: "lightly_active" as const },
      { birthDate: "1975-07-01", heightCm: 190, weightKg: 120, activityLevel: "athlete" as const },
    ];
    for (const goal of goals)
      for (const gender of genders)
        for (const person of people)
          for (const days of [0, 3, 6])
            for (const experienceLevel of [null, "beginner", "intermediate", "advanced"]) {
            const input = { ...person, gender, primaryGoal: goal, trainingDaysPerWeek: days, experienceLevel };
            const ts = recommendOnboardingNutrition(input, asOf);
            const db = await sql(input, true);
            expect(db, JSON.stringify(input)).toEqual({
              maintenance: ts.maintenanceCalories,
              target: ts.calorieTarget,
              protein: ts.proteinGoalG,
              carbs: ts.carbsGoalG,
              fat: ts.fatGoalG,
            });
          }
  });

  it("updates an app-set target and leaves a typed one alone", async () => {
    const auto = "80000000-0000-4000-8000-000000000001";
    const typed = "80000000-0000-4000-8000-000000000002";
    const profile = { gender: "male" as const, birthDate: "1996-08-24", heightCm: 180, weightKg: 80, activityLevel: "sedentary" as const, trainingDaysPerWeek: 4, primaryGoal: "recomposition" as const };
    const old = await sql(profile, false);
    for (const [id, calories] of [[auto, old!.target], [typed, 2500]] as const) {
      await createAuthUser(s.db, id, `${id}@backfill.test`);
      await s.db.query(
        `update public.profiles set gender = 'male', birth_date = '1996-08-24', height_cm = 180, weight_kg = 80,
           activity_level = 'sedentary', training_days_per_week = 4 where id = $1`,
        [id],
      );
      await s.db.query(
        `insert into public.user_settings (user_id, primary_goal) values ($1, 'recomposition')
         on conflict (user_id) do update set primary_goal = 'recomposition'`,
        [id],
      );
      await s.db.query(
        `insert into public.analytics_daily (user_id, entry_date, calorie_goal, protein_goal_g) values ($1, current_date - 3, 9999, 1), ($1, current_date - 1, $2, 144)`,
        [id, calories],
      );
    }
    await s.db.exec(BACKFILL_SQL);
    const read = async (id: string) =>
      (await s.db.query<{ d: string; c: number; p: number }>(
        "select entry_date::text as d, calorie_goal as c, protein_goal_g as p from public.analytics_daily where user_id = $1 order by entry_date",
        [id],
      )).rows;
    const fresh = recommendOnboardingNutrition(profile, asOf);
    const autoRows = await read(auto);
    expect(autoRows[1]).toMatchObject({ c: fresh.calorieTarget, p: fresh.proteinGoalG });
    expect(autoRows[0]).toMatchObject({ c: 9999, p: 1 });
    expect((await read(typed))[1]).toMatchObject({ c: 2500, p: 144 });
    expect(fresh.calorieTarget).toBeGreaterThan(old!.target);
  });
});
