/**
 * Audit 2026-12-26: once onboarding is finished (ACTIVE), a signed-in user
 * cannot move their own birth date through PostgREST (that would let a
 * 16-17 year old leave the under-18 protections). Before ACTIVE it can still
 * be fixed, and the service role can always correct it.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  K011_LEGACY_BEFORE,
  SHAPES,
  asRole,
  bootSupabaseLike,
  createAuthUser,
  type ShapeDb,
} from "./helpers/pglite-supabase";

const USER = "40000000-0000-4000-8000-0000000000b1";

const yearsAgo = (years: number) => {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - years);
  return d.toISOString().slice(0, 10);
};

describe.each(SHAPES)("birth date is locked after activation on the $name shape", ({ legacy }) => {
  let s: ShapeDb;

  const asUser = <T>(fn: () => Promise<T>) => asRole(s.db, "authenticated", USER, fn);
  const birthDate = async () => {
    const row = (
      await s.db.query<{ birth_date: string | Date | null }>(
        "select birth_date::text as birth_date from public.profiles where id = $1",
        [USER],
      )
    ).rows[0]!;
    return row.birth_date;
  };

  beforeAll(async () => {
    s = await bootSupabaseLike({ legacy, legacyBefore: K011_LEGACY_BEFORE });
    await createAuthUser(s.db, USER, "birth-lock@db-shape.test");
  }, 60_000);

  afterAll(async () => {
    await s?.db.close();
  });

  it("boots every migration", () => {
    expect(s.failed).toEqual([]);
  });

  it("lets the user fix the date before onboarding is finished", async () => {
    await asUser(() =>
      s.db.query("update public.profiles set birth_date = $2 where id = $1", [USER, yearsAgo(17)]),
    );
    await asUser(() =>
      s.db.query("update public.profiles set birth_date = $2 where id = $1", [USER, yearsAgo(16)]),
    );
    expect(await birthDate()).toBe(yearsAgo(16));
  });

  it("keeps the old date when an ACTIVE user tries to change it", async () => {
    await asRole(s.db, "service_role", USER, () =>
      s.db.query("update public.profiles set onboarding_status = 'ACTIVE' where id = $1", [USER]),
    );
    await asUser(() =>
      s.db.query("update public.profiles set birth_date = $2, display_name = 'still saved' where id = $1", [
        USER,
        yearsAgo(30),
      ]),
    );
    expect(await birthDate()).toBe(yearsAgo(16));
    const name = await s.db.query<{ display_name: string }>(
      "select display_name from public.profiles where id = $1",
      [USER],
    );
    expect(name.rows[0]!.display_name).toBe("still saved");
  });

  it("still lets the server (service role) correct it", async () => {
    await asRole(s.db, "service_role", USER, () =>
      s.db.query("update public.profiles set birth_date = $2 where id = $1", [USER, yearsAgo(25)]),
    );
    expect(await birthDate()).toBe(yearsAgo(25));
  });
});
