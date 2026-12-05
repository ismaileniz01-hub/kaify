/**
 * K-116: the leaderboard was on by default for 16-17 year olds. Setting or
 * changing a birth date that makes the user a minor now hides them; an adult
 * stays visible, and a minor's own later opt-in is kept.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  K011_LEGACY_BEFORE,
  SHAPES,
  bootSupabaseLike,
  createAuthUser,
  type ShapeDb,
} from "./helpers/pglite-supabase";

const MINOR = "40000000-0000-4000-8000-000000001161";
const ADULT = "40000000-0000-4000-8000-000000001162";

describe.each(SHAPES)("minors are off the leaderboard by default on the $name shape (K-116)", ({ legacy }) => {
  let s: ShapeDb;

  const setBirth = (id: string, yearsAgo: number) =>
    s.db.exec(`
      begin;
      select set_config('app.guard_bypass', 'on', true);
      update public.profiles
         set birth_date = current_date - interval '${yearsAgo} years'
       where id = '${id}';
      commit;
    `);
  const optOut = async (id: string) =>
    (
      await s.db.query<{ v: boolean }>(
        "select leaderboard_opt_out as v from public.profiles where id = $1",
        [id],
      )
    ).rows[0]?.v;

  beforeAll(async () => {
    s = await bootSupabaseLike({ legacy, legacyBefore: K011_LEGACY_BEFORE });
    await createAuthUser(s.db, MINOR, "k116-minor@db-shape.test");
    await createAuthUser(s.db, ADULT, "k116-adult@db-shape.test");
  }, 60_000);

  afterAll(async () => {
    await s?.db.close();
  });

  it("boots every migration", () => {
    expect(s.failed).toEqual([]);
  });

  it("a 16-year-old is hidden when the birth date is set", async () => {
    expect(await optOut(MINOR)).toBe(false);
    await setBirth(MINOR, 16);
    expect(await optOut(MINOR)).toBe(true);
  });

  it("an adult stays visible", async () => {
    await setBirth(ADULT, 30);
    expect(await optOut(ADULT)).toBe(false);
  });

  it("a minor's own later opt-in is kept", async () => {
    await s.db.exec(`
      begin;
      select set_config('app.guard_bypass', 'on', true);
      update public.profiles set leaderboard_opt_out = false where id = '${MINOR}';
      commit;
    `);
    expect(await optOut(MINOR)).toBe(false);
  });
});
