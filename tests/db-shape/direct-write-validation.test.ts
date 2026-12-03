/**
 * K-021: a signed-in user can write through PostgREST with their own JWT and
 * skip the API's zod validation. The database must enforce the same bounds:
 * free text is capped (it reaches the public leaderboard and AI prompts),
 * numeric/birth-date values out of range are refused, and support tickets
 * and messages are written only by the server (service role).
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

// Our trigger says "out of range"; older CHECKs / column types may refuse first.
const OUT_OF_RANGE = /out of range|violates check constraint|numeric field overflow/;
const USER = "40000000-0000-4000-8000-000000000001";

const yearsAgo = (years: number) => {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - years);
  return d.toISOString().slice(0, 10);
};

describe.each(SHAPES)("direct PostgREST writes are bounded on the $name shape (K-021)", ({ legacy }) => {
  let s: ShapeDb;

  const asUser = <T>(fn: () => Promise<T>) => asRole(s.db, "authenticated", USER, fn);
  const profile = async () =>
    (await s.db.query<Record<string, unknown>>("select * from public.profiles where id = $1", [USER])).rows[0]!;

  beforeAll(async () => {
    s = await bootSupabaseLike({ legacy, legacyBefore: K011_LEGACY_BEFORE });
    await createAuthUser(s.db, USER, "k021@db-shape.test");
  }, 60_000);

  afterAll(async () => {
    await s?.db.close();
  });

  it("boots every migration", () => {
    expect(s.failed).toEqual([]);
  });

  it("caps free-text profile fields at the API limits", async () => {
    await asUser(() =>
      s.db.query(
        "update public.profiles set display_name = $2, bio = $3, city_name = $4 where id = $1",
        [USER, "x".repeat(200_000), "b".repeat(5_000), "c".repeat(500)],
      ),
    );
    const p = await profile();
    expect(String(p.display_name).length).toBe(80);
    expect(String(p.bio).length).toBe(1000);
    expect(String(p.city_name).length).toBe(100);
  });

  it("caps the legacy full_name mirror too", async () => {
    if (!legacy) return;
    await asUser(() =>
      s.db.query("update public.profiles set full_name = $2 where id = $1", [USER, "f".repeat(10_000)]),
    );
    expect(String((await profile()).full_name).length).toBe(80);
  });

  it.each([
    ["height_cm", 5],
    ["height_cm", 900],
    ["weight_kg", 2],
    ["weight_kg", 9000],
  ])("refuses %s = %s", async (column, value) => {
    await expect(
      asUser(() => s.db.query(`update public.profiles set ${column} = $2 where id = $1`, [USER, value])),
    ).rejects.toThrow(OUT_OF_RANGE);
  });

  it("refuses an under-16 or implausible birth date", async () => {
    for (const bad of [yearsAgo(8), "1850-01-01"]) {
      await expect(
        asUser(() => s.db.query("update public.profiles set birth_date = $2 where id = $1", [USER, bad])),
      ).rejects.toThrow(OUT_OF_RANGE);
    }
  });

  it("accepts in-range values", async () => {
    await asUser(() =>
      s.db.query(
        "update public.profiles set height_cm = 180, weight_kg = 80.5, birth_date = $2, country_code = 'TR' where id = $1",
        [USER, yearsAgo(30)],
      ),
    );
    const p = await profile();
    expect(p.height_cm).toBe(180);
    expect(p.country_code).toBe("TR");
  });

  it("users cannot create support tickets or messages directly", async () => {
    await expect(
      asUser(() =>
        s.db.query("insert into public.support_tickets(user_id, subject) values ($1, 'spam')", [USER]),
      ),
    ).rejects.toThrow(/permission denied|row-level security/);

    const ticket = await s.db.query<{ id: string }>(
      "insert into public.support_tickets(user_id, subject) values ($1, 'real') returning id",
      [USER],
    );
    const ticketId = ticket.rows[0]!.id;
    await expect(
      asUser(() =>
        s.db.query("insert into public.support_messages(ticket_id, sender, body) values ($1, 'user', 'spam')", [
          ticketId,
        ]),
      ),
    ).rejects.toThrow(/permission denied|row-level security/);

    const own = await asUser(() =>
      s.db.query<{ id: string }>("select id from public.support_tickets where user_id = $1", [USER]),
    );
    expect(own.rows.map((r) => r.id)).toEqual([ticketId]);
  });
});
