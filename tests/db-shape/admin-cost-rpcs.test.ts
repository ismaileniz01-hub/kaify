/**
 * K-040: the operator cost/quota RPCs were granted to service_role only but
 * still checked is_admin() (auth.uid()), so every call failed and the admin
 * cost panel showed 500s and zeros. They must work for the service role and
 * stay closed to signed-in users.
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

const USER = "40000000-0000-4000-8000-000000000040";

const CALLS: Array<[string, Record<string, number>]> = [
  ["admin_get_ai_cost_summary", { p_days: 7 }],
  ["admin_get_ai_cost_by_user", { p_days: 7, p_limit: 10 }],
  ["admin_get_quota_events", { p_days: 7, p_limit: 10 }],
  ["admin_get_overview_stats", {}],
];

describe.each(SHAPES)("operator cost RPCs on the $name shape (K-040)", ({ legacy }) => {
  let s: ShapeDb;

  beforeAll(async () => {
    s = await bootSupabaseLike({ legacy, legacyBefore: K011_LEGACY_BEFORE });
    await createAuthUser(s.db, USER, "k040@db-shape.test");
  }, 60_000);

  afterAll(async () => {
    await s?.db.close();
  });

  it.each(CALLS)("%s answers the service role", async (fn, args) => {
    const admin = makeFakeSupabaseClient(s.db, { role: "service_role" });
    const { error } = await admin.rpc(fn, args);
    expect(error).toBeNull();
  });

  it.each(CALLS)("%s stays closed to a signed-in user", async (fn, args) => {
    const user = makeFakeSupabaseClient(s.db, { role: "authenticated", uid: USER });
    const { error } = await user.rpc(fn, args);
    expect(error).not.toBeNull();
  });
});
