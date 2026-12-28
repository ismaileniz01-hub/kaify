/**
 * Settings → Privacy and security lists the member's own devices and signs one
 * of them out. Nobody may see or end a session of another account.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asRole, bootSupabaseLike, createAuthUser, type ShapeDb } from "./helpers/pglite-supabase";

const ME = "30000000-0000-4000-8000-0000000000a1";
const OTHER = "30000000-0000-4000-8000-0000000000b1";
const HERE = "40000000-0000-4000-8000-0000000000a1";
const LAPTOP = "40000000-0000-4000-8000-0000000000a2";
const EXPIRED = "40000000-0000-4000-8000-0000000000a3";
const THEIRS = "40000000-0000-4000-8000-0000000000b1";

describe("a member's own sessions", () => {
  let s: ShapeDb;

  const asMe = <T>(run: () => Promise<T>) =>
    asRole(s.db, "authenticated", ME, async () => {
      await s.db.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: ME, role: "authenticated", session_id: HERE }),
      ]);
      return run();
    });
  const left = async () =>
    (await s.db.query<{ id: string }>("select id from auth.sessions order by id")).rows.map((row) => row.id);

  beforeAll(async () => {
    s = await bootSupabaseLike();
    await createAuthUser(s.db, ME, "me@db-shape.test");
    await createAuthUser(s.db, OTHER, "other@db-shape.test");
    await s.db.query(
      `insert into auth.sessions (id, user_id, user_agent, not_after) values
         ($1, $5, 'Kaify iPhone', null), ($2, $5, 'Windows Chrome', null),
         ($3, $5, 'Old phone', now() - interval '1 day'), ($4, $6, 'Someone else', null)`,
      [HERE, LAPTOP, EXPIRED, THEIRS, ME, OTHER],
    );
  }, 60_000);

  afterAll(async () => {
    await s?.db.close();
  });

  it("lists only live sessions of the caller, this device first", async () => {
    const rows = await asMe(
      async () =>
        (await s.db.query<{ id: string; is_current: boolean }>("select id, is_current from public.list_my_sessions()"))
          .rows,
    );
    expect(rows).toEqual([
      { id: HERE, is_current: true },
      { id: LAPTOP, is_current: false },
    ]);
  });

  it("cannot end this device's session or another account's", async () => {
    for (const id of [HERE, THEIRS]) {
      await asMe(() => s.db.query("select public.revoke_my_session($1)", [id]));
    }
    expect(await left()).toEqual([HERE, LAPTOP, EXPIRED, THEIRS]);
  });

  it("ends one other session of the caller", async () => {
    await asMe(() => s.db.query("select public.revoke_my_session($1)", [LAPTOP]));
    expect(await left()).toEqual([HERE, EXPIRED, THEIRS]);
  });

  it("is closed to visitors", async () => {
    await expect(
      asRole(s.db, "anon", ME, () => s.db.query("select * from public.list_my_sessions()")),
    ).rejects.toThrow(/permission denied/);
  });
});
