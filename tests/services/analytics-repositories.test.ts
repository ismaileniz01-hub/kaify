/** Analytics read/write repositories: K-043 errors are thrown, never read as "no data". */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createFakeSupabase, filterValue } from "../helpers/fake-supabase";

const db = createFakeSupabase();
const h = vi.hoisted(() => ({ invalidated: [] as string[] }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabaseClient: () => db.client }));
vi.mock("@/lib/supabase/server", () => ({ createServerSupabaseClient: async () => db.client }));
vi.mock("@/lib/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("@/lib/cache/invalidate", () => ({
  invalidateUserReadCaches: async (id: string) => void h.invalidated.push(id),
}));

import * as read from "@/lib/repositories/analytics-read.repository";
import * as write from "@/lib/repositories/analytics-write.repository";

const fail = { data: null, error: { message: "boom", code: "XX000" } };
let client: SupabaseClient;

beforeEach(async () => {
  db.reset();
  h.invalidated.length = 0;
  client = await read.createAnalyticsReadClient();
  expect(read.createAnalyticsAdminReadClient()).toBe(db.client);
});

describe("analytics reads", () => {
  it("return rows, numbers and defaults", async () => {
    db.queue("analytics_daily:select", { data: { entry_date: "2026-12-06", steps: 10 }, error: null });
    expect(await read.readAnalyticsDailyRow(client, "u1", "2026-12-06")).toMatchObject({ steps: 10 });
    db.reset();
    expect(await read.readAnalyticsDailyRow(client, "u1", "2026-12-06")).toBeNull();
    expect(await read.readHealthStepsRange(client, "u1", "a", "b")).toEqual([]);
    expect(await read.readPreviousWeightKg(client, "u1", "d")).toBeNull();
    expect(await read.readLatestWeightKg(client, "u1", "d")).toBeNull();
    expect(await read.readProfileWeightKg(client, "u1")).toBeNull();
    expect(await read.readUserTimezone(client, "u1")).toBe("UTC");
    expect(await read.readMealTotalsRow(client, "u1", "d")).toBeNull();
    expect(await read.readMayaAnalysisMessages(client, "u1", "s", "e")).toEqual([]);
    expect(await read.readLeoAnalysisMessages(client, "u1", "s", "e")).toEqual([]);
    expect(await read.readNutritionRecommendationProfile(client, "u1")).toBeNull();

    db.queue("analytics_daily:select", { data: { weight_kg: "72.5" }, error: null });
    expect(await read.readLatestWeightKg(client, "u1", "d")).toBe(72.5);
    expect(await read.readPreviousWeightKg(client, "u1", "d")).toBe(72.5);
    db.queue("profiles:select", { data: { weight_kg: 80, timezone: "Europe/Istanbul" }, error: null });
    expect(await read.readProfileWeightKg(client, "u1")).toBe(80);
    expect(await read.readUserTimezone(client, "u1")).toBe("Europe/Istanbul");
  });

  it("read body scans stored as score or analysis (K-097)", async () => {
    await read.readLeoAnalysisMessages(client, "u1", "2026-12-01", "2026-12-06");
    const call = db.callsTo("chat_messages", "select")[0]!;
    expect(filterValue(call, "in", "message_type")).toEqual(["score", "analysis"]);
    expect(filterValue(call, "eq", "coach_id")).toBe("leo");
  });

  it("maps the nutrition profile with the user's goal", async () => {
    db.queue("profiles:select", {
      data: { gender: "female", birth_date: "1990-01-01", height_cm: 170, weight_kg: 60, activity_level: "active", training_days_per_week: 4, experience_level: "intermediate" },
      error: null,
    });
    db.queue("user_settings:select", { data: { primary_goal: "lose" }, error: null });
    expect(await read.readNutritionRecommendationProfile(client, "u1")).toEqual({
      gender: "female",
      birthDate: "1990-01-01",
      heightCm: 170,
      weightKg: 60,
      activityLevel: "active",
      trainingDaysPerWeek: 4,
      experienceLevel: "intermediate",
      primaryGoal: "lose",
    });
    db.reset();
    db.queue("user_settings:select", fail);
    await expect(read.readNutritionRecommendationProfile(client, "u1")).rejects.toBeInstanceOf(read.AnalyticsReadError);
  });

  it("fall back to the pre-migration columns during a rolling deploy", async () => {
    db.queue("analytics_daily:select", fail, { data: { calorie_goal: 2000 }, error: null });
    expect(await read.readLatestGoalRow(client, "u1", "d")).toEqual({ calorie_goal: 2000 });
    db.reset();
    db.queue("analytics_daily:select", fail, { data: [{ entry_date: "d" }], error: null });
    expect(await read.readWeeklyAnalyticsSummary(client, "u1", "a", "b")).toEqual([{ entry_date: "d" }]);
    db.reset();
    db.queue("analytics_daily:select", { data: { calorie_goal: 1 }, error: null });
    expect(await read.readLatestGoalRow(client, "u1", "d")).toEqual({ calorie_goal: 1 });
    expect(await read.readWeeklyAnalyticsSummary(client, "u1", "a", "b")).toEqual({ calorie_goal: 1 });
  });

  it("throw AnalyticsReadError on every database error", async () => {
    db.queue("analytics_daily:select", fail);
    db.queue("health_steps:select", fail);
    db.queue("profiles:select", fail);
    db.queue("chat_messages:select", fail);
    const calls = [
      () => read.readAnalyticsDailyRow(client, "u1", "d"),
      () => read.readHealthStepsRange(client, "u1", "a", "b"),
      () => read.readPreviousWeightKg(client, "u1", "d"),
      () => read.readLatestWeightKg(client, "u1", "d"),
      () => read.readLatestGoalRow(client, "u1", "d"),
      () => read.readProfileWeightKg(client, "u1"),
      () => read.readWeeklyAnalyticsSummary(client, "u1", "a", "b"),
      () => read.readNutritionRecommendationProfile(client, "u1"),
      () => read.readMayaAnalysisMessages(client, "u1", "s", "e"),
      () => read.readLeoAnalysisMessages(client, "u1", "s", "e"),
      () => read.readMealTotalsRow(client, "u1", "d"),
      () => read.readUserTimezone(client, "u1"),
    ];
    for (const call of calls) {
      const error = await call().then(() => null, (e: unknown) => e);
      expect(error).toBeInstanceOf(read.AnalyticsReadError);
      expect((error as read.AnalyticsReadError).code).toBe("XX000");
    }
  });
});

describe("analytics writes", () => {
  it("call the atomic RPCs", async () => {
    await write.writeAnalyticsDailyPatch("u1", "d", { steps: 100 });
    await write.writeAnalyticsMealIncrement("u1", "d", { calories: 500, protein: 30, carbs: 50, fat: 10 });
    await write.writeAnalyticsWorkoutIncrement("u1", "d");
    await write.writeConfirmAnalyticsPending("u1", "p1");
    expect(db.calls.map((c) => c.table)).toEqual([
      "upsert_analytics_daily",
      "increment_analytics_meals",
      "increment_analytics_workouts",
      "confirm_analytics_pending",
    ]);
    expect(db.calls[1]!.payload).toMatchObject({ p_calories: 500, p_protein: 30 });
  });

  it("map RPC failures", async () => {
    db.queue("rpc:upsert_analytics_daily", fail);
    await expect(write.writeAnalyticsDailyPatch("u1", "d", null)).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
    db.queue("rpc:increment_analytics_meals", fail);
    await expect(write.writeAnalyticsMealIncrement("u1", "d", { calories: 1, protein: 1, carbs: 1, fat: 1 })).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
    db.queue("rpc:increment_analytics_workouts", fail);
    await expect(write.writeAnalyticsWorkoutIncrement("u1", "d")).rejects.toThrow("boom");
    db.queue("rpc:confirm_analytics_pending", { data: null, error: { message: "none", code: "P0002" } });
    await expect(write.writeConfirmAnalyticsPending("u1", "p1")).rejects.toMatchObject({ code: "NOT_FOUND" });
    db.reset();
    db.queue("rpc:confirm_analytics_pending", fail);
    await expect(write.writeConfirmAnalyticsPending("u1", "p1")).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
  });

  it("upserts step batches per source and skips empty ones", async () => {
    await write.writeHealthStepsBatch("u1", []);
    expect(db.calls).toHaveLength(0);
    await write.writeHealthStepsBatch("u1", [{ date: "d", steps: 900, source: "healthkit" }]);
    const call = db.callsTo("health_steps", "upsert")[0]!;
    expect(call.payload).toEqual([expect.objectContaining({ user_id: "u1", entry_date: "d", steps: 900, source: "healthkit" })]);
    expect(call.options).toEqual({ onConflict: "user_id,entry_date,source" });
    db.queue("health_steps:upsert", fail);
    await expect(write.writeHealthStepsBatch("u1", [{ date: "d", steps: 1, source: "manual" }])).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
    await write.invalidateAnalyticsUserCache("u1");
    expect(h.invalidated).toEqual(["u1"]);
  });
});
