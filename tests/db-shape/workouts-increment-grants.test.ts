/**
 * K-006 follow-up: production has no increment_analytics_workouts, so the
 * K-006 migration creates it there with the default PUBLIC execute grant.
 * This reproduces that path (drop, then replay the K-006 migration) and checks
 * that only the service role can call it afterwards.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { K011_LEGACY_BEFORE, SHAPES, bootSupabaseLike, type ShapeDb } from "./helpers/pglite-supabase";

const MIG = join(process.cwd(), "supabase/migrations");
const K006 = readFileSync(join(MIG, "20261204120000_k006_daily_goals_carry_forward.sql"), "utf8");
const GRANTS = readFileSync(join(MIG, "20261204180000_k006_workouts_increment_grants.sql"), "utf8");

describe.each(SHAPES)("increment_analytics_workouts grants on the $name shape", ({ legacy }) => {
  let s: ShapeDb;

  beforeAll(async () => {
    s = await bootSupabaseLike({ legacy, legacyBefore: K011_LEGACY_BEFORE });
    // Production state: the function never existed before K-006.
    await s.db.exec("drop function if exists public.increment_analytics_workouts(uuid, date);");
    await s.db.exec(K006);
    await s.db.exec(GRANTS);
  }, 60_000);

  afterAll(async () => {
    await s?.db.close();
  });

  it("boots every migration", () => {
    expect(s.failed).toEqual([]);
  });

  it("only the service role can execute it", async () => {
    const r = await s.db.query<{ anon: boolean; auth: boolean; svc: boolean }>(
      `select has_function_privilege('anon', 'public.increment_analytics_workouts(uuid, date)', 'execute') as anon,
              has_function_privilege('authenticated', 'public.increment_analytics_workouts(uuid, date)', 'execute') as auth,
              has_function_privilege('service_role', 'public.increment_analytics_workouts(uuid, date)', 'execute') as svc`,
    );
    expect(r.rows[0]).toEqual({ anon: false, auth: false, svc: true });
  });
});
