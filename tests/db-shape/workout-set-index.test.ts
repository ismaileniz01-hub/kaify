/**
 * K-029: set numbers were one session-wide counter capped at 8, so a session
 * of 3 exercises x 3 sets stored the ninth set as "set 8", and the database
 * check (1..8) blocked anything above. Sets now count per exercise.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  K011_LEGACY_BEFORE,
  SHAPES,
  bootSupabaseLike,
  createAuthUser,
  type ShapeDb,
} from "./helpers/pglite-supabase";
import { makeFakeSupabaseClient } from "./helpers/fake-supabase-client";

const h = vi.hoisted(() => ({ admin: null as unknown }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabaseClient: () => h.admin }));
vi.mock("@/lib/feature-flags", () => ({ featureFlags: { workoutPlans: () => true } }));
vi.mock("@/lib/services/analytics.service", () => ({ incrementTodayWorkout: async () => 1 }));

import { logWorkoutSession } from "@/lib/services/workout-plan.service";

const USER = "40000000-0000-4000-8000-000000000029";
const EXERCISES = ["library.ex.gym.bench_press", "library.ex.gym.barbell_squat", "library.ex.gym.barbell_row"];

describe.each(SHAPES)("workout set numbering on the $name shape (K-029)", ({ legacy }) => {
  let s: ShapeDb;

  beforeAll(async () => {
    s = await bootSupabaseLike({ legacy, legacyBefore: K011_LEGACY_BEFORE });
    await createAuthUser(s.db, USER, "k029@db-shape.test");
  }, 60_000);

  beforeEach(() => {
    h.admin = makeFakeSupabaseClient(s.db, { role: "service_role" });
  });

  afterAll(async () => {
    await s?.db.close();
  });

  it("boots every migration", () => {
    expect(s.failed).toEqual([]);
  });

  it("numbers 3 x 3 sets 1..3 per exercise, then continues per exercise", async () => {
    const sets = EXERCISES.flatMap((exerciseKey) =>
      [1, 2, 3].map(() => ({ exerciseKey, reps: 8, loadKg: 40 })),
    );
    await logWorkoutSession({ userId: USER, status: "completed", sets });
    await logWorkoutSession({
      userId: USER,
      status: "completed",
      sets: [{ exerciseKey: EXERCISES[0]!, reps: 8, loadKg: 40 }],
    });
    const rows = (
      await s.db.query<{ exercise_key: string; set_index: number }>(
        "select exercise_key, set_index from public.workout_set_logs where user_id = $1 order by exercise_key, set_index",
        [USER],
      )
    ).rows;
    const byExercise = (key: string) => rows.filter((r) => r.exercise_key === key).map((r) => r.set_index);
    expect(byExercise(EXERCISES[0]!)).toEqual([1, 2, 3, 4]);
    expect(byExercise(EXERCISES[1]!)).toEqual([1, 2, 3]);
    expect(byExercise(EXERCISES[2]!)).toEqual([1, 2, 3]);
  });

  it("the database accepts more than eight sets of one exercise", async () => {
    const sets = Array.from({ length: 10 }, () => ({ exerciseKey: "library.ex.gym.deadlift", reps: 5, loadKg: 100 }));
    await logWorkoutSession({ userId: USER, status: "completed", sets });
    const max = (
      await s.db.query<{ m: number }>(
        "select max(set_index)::int as m from public.workout_set_logs where user_id = $1 and exercise_key = 'library.ex.gym.deadlift'",
        [USER],
      )
    ).rows[0]!.m;
    expect(max).toBe(10);
  });
});
