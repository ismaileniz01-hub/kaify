/**
 * K-020: SECURITY DEFINER RPCs set `app.guard_bypass` with is_local = true, so
 * the flag outlives the RPC until the transaction ends. Any later statement in
 * the same transaction (a pg_graphql multi-mutation, say) ran with the guard
 * off and could write profiles.role = 'admin'. The guard must honour the flag
 * only while running as the function owner, never as a client role.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asRole, bootSupabaseLike, createAuthUser, type ShapeDb } from "./helpers/pglite-supabase";

const USER = "30000000-0000-4000-8000-000000000001";

describe("protect_profile_columns ignores a leaked guard_bypass (K-020)", () => {
  let s: ShapeDb;

  const roleOf = async () =>
    (await s.db.query<{ role: string }>("select role::text as role from public.profiles where id = $1", [USER]))
      .rows[0]!.role;

  beforeAll(async () => {
    s = await bootSupabaseLike();
    await createAuthUser(s.db, USER, "k020@db-shape.test");
  }, 60_000);

  afterAll(async () => {
    await s?.db.close();
  });

  it("boots every migration", () => {
    expect(s.failed).toEqual([]);
  });

  it("a client role cannot use a bypass flag left on in its transaction", async () => {
    await asRole(s.db, "authenticated", USER, async () => {
      // What a definer RPC earlier in the same transaction leaves behind.
      await s.db.exec("select set_config('app.guard_bypass', 'on', true)");
      await s.db.query("update public.profiles set role = 'admin' where id = $1", [USER]);
    });
    expect(await roleOf()).not.toBe("admin");
  });

  it("the function owner (definer RPC context) still bypasses the guard", async () => {
    await s.db.exec("begin");
    await s.db.query(`select set_config('request.jwt.claims', $1, true)`, [
      JSON.stringify({ sub: USER, role: "authenticated" }),
    ]);
    await s.db.exec("select set_config('app.guard_bypass', 'on', true)");
    await s.db.query("update public.profiles set onboarding_status = 'ACTIVE' where id = $1", [USER]);
    await s.db.exec("commit");
    const r = await s.db.query<{ s: string }>(
      "select onboarding_status::text as s from public.profiles where id = $1",
      [USER],
    );
    expect(r.rows[0]!.s).toBe("ACTIVE");
  });

  it("every function that sets the bypass is SECURITY DEFINER", async () => {
    const r = await s.db.query<{ name: string }>(
      `select p.proname as name from pg_proc p
         join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public'
          and p.prosrc like '%set_config(''app.guard_bypass'', ''on''%'
          and not p.prosecdef`,
    );
    expect(r.rows.map((x) => x.name)).toEqual([]);
  });
});
