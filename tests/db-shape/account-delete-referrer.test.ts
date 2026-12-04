/**
 * K-009: profiles.referred_by_code referenced profiles.referral_code with no
 * ON DELETE action, so a user who had invited anyone could not be deleted
 * (23503) — after the app had already cancelled their subscription and wiped
 * their avatar. The inviter must be deletable, the invitee keeps their account
 * with the referral link cleared, and the app gets a side-effect-free
 * preflight to run before any irreversible step.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  K011_LEGACY_BEFORE,
  SHAPES,
  bootSupabaseLike,
  createAuthUser,
  type ShapeDb,
} from "./helpers/pglite-supabase";

const INVITER = "40000000-0000-4000-8000-000000000091";
const INVITEE = "40000000-0000-4000-8000-000000000092";
const LONER = "40000000-0000-4000-8000-000000000093";

describe.each(SHAPES)("deleting a user who invited someone on the $name shape (K-009)", ({ legacy }) => {
  let s: ShapeDb;

  const profile = async (id: string) =>
    (
      await s.db.query<{ id: string; referred_by_code: string | null }>(
        "select id, referred_by_code from public.profiles where id = $1",
        [id],
      )
    ).rows[0];

  beforeAll(async () => {
    s = await bootSupabaseLike({ legacy, legacyBefore: K011_LEGACY_BEFORE });
    await createAuthUser(s.db, INVITER, "k009-inviter@db-shape.test");
    await createAuthUser(s.db, INVITEE, "k009-invitee@db-shape.test");
    await createAuthUser(s.db, LONER, "k009-loner@db-shape.test");
    // What process_referral writes (it runs with the guard bypass).
    await s.db.exec("begin");
    await s.db.exec("select set_config('app.guard_bypass', 'on', true)");
    await s.db.query(
      `update public.profiles set referred_by_code =
         (select referral_code from public.profiles where id = $1) where id = $2`,
      [INVITER, INVITEE],
    );
    await s.db.exec("commit");
    expect((await profile(INVITEE))!.referred_by_code).not.toBeNull();
  }, 60_000);

  afterAll(async () => {
    await s?.db.close();
  });

  it("boots every migration", () => {
    expect(s.failed).toEqual([]);
  });

  it("the preflight reports no blocker and changes nothing", async () => {
    const r = await s.db.query<{ blocker: string | null }>(
      "select public.account_delete_preflight($1) as blocker",
      [INVITER],
    );
    expect(r.rows[0]!.blocker).toBeNull();
    expect(await profile(INVITER)).toBeDefined();
    expect((await profile(INVITEE))!.referred_by_code).not.toBeNull();
  });

  it("the preflight is not callable by clients", async () => {
    const r = await s.db.query<{ anon: boolean; auth: boolean; svc: boolean }>(
      `select has_function_privilege('anon', 'public.account_delete_preflight(uuid)', 'execute') as anon,
              has_function_privilege('authenticated', 'public.account_delete_preflight(uuid)', 'execute') as auth,
              has_function_privilege('service_role', 'public.account_delete_preflight(uuid)', 'execute') as svc`,
    );
    expect(r.rows[0]).toEqual({ anon: false, auth: false, svc: true });
  });

  it("deleting the inviter succeeds and clears the invitee's link", async () => {
    await s.db.query("delete from auth.users where id = $1", [INVITER]);
    expect(await profile(INVITER)).toBeUndefined();
    const invitee = await profile(INVITEE);
    expect(invitee).toBeDefined();
    expect(invitee!.referred_by_code).toBeNull();
  });

  it("a user cannot clear their own referral link directly", async () => {
    await s.db.exec("begin");
    await s.db.exec("select set_config('app.guard_bypass', 'on', true)");
    await s.db.query(
      `update public.profiles set referred_by_code =
         (select referral_code from public.profiles where id = $1) where id = $2`,
      [LONER, INVITEE],
    );
    await s.db.exec("commit");
    await s.db.exec("begin");
    await s.db.query(`select set_config('request.jwt.claims', $1, true)`, [
      JSON.stringify({ sub: INVITEE, role: "authenticated" }),
    ]);
    await s.db.exec("set local role authenticated");
    await s.db.query("update public.profiles set referred_by_code = null where id = $1", [INVITEE]);
    await s.db.exec("commit");
    expect((await profile(INVITEE))!.referred_by_code).not.toBeNull();
  });
});
