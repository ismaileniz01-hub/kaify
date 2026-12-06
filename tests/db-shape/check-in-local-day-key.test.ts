/**
 * K-098: the daily check-in gem key used the UTC date while the streak counts
 * the user's local date, so two local days inside one UTC day advanced the
 * streak but paid gems once. The key must name the local day.
 *
 * now() cannot be moved here, so two users sit in UTC+14 and UTC-11: at any
 * moment at least one of them has a local date different from the UTC date.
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

const USERS = [
  { id: "40000000-0000-4000-8000-000000000981", tz: "Pacific/Kiritimati" },
  { id: "40000000-0000-4000-8000-000000000982", tz: "Pacific/Pago_Pago" },
];

describe.each(SHAPES)("daily check-in gem key on the $name shape (K-098)", ({ legacy }) => {
  let s: ShapeDb;

  beforeAll(async () => {
    s = await bootSupabaseLike({ legacy, legacyBefore: K011_LEGACY_BEFORE });
    for (const [i, user] of USERS.entries()) {
      await createAuthUser(s.db, user.id, `k098-${i}@db-shape.test`);
      await s.db.exec(`
        begin;
        select set_config('app.guard_bypass', 'on', true);
        update public.profiles set timezone = '${user.tz}' where id = '${user.id}';
        commit;
      `);
    }
  }, 60_000);

  afterAll(async () => {
    await s?.db.close();
  });

  it("keys the gem award on the user's local day", async () => {
    for (const user of USERS) {
      const result = await asRole(s.db, "service_role", null, async () =>
        (await s.db.query<{ r: { checked_in_date: string; gems_awarded: number } }>(
          "select public.perform_daily_check_in($1, $2::uuid) as r",
          [`k098-${user.tz}`, user.id],
        )).rows[0]!.r,
      );
      expect(result.gems_awarded).toBe(10);
      const keys = await s.db.query<{ idempotency_key: string }>(
        "select idempotency_key from public.gem_ledger where user_id = $1 and idempotency_key like 'daily_check_in:%'",
        [user.id],
      );
      expect(keys.rows.map((row) => row.idempotency_key)).toEqual([
        `daily_check_in:${user.id}:${result.checked_in_date}`,
      ]);
    }
  });

  it("a second call on the same local day pays nothing", async () => {
    const user = USERS[0]!;
    const again = await asRole(s.db, "service_role", null, async () =>
      (await s.db.query<{ r: { already_checked_in: boolean; gems_awarded: number } }>(
        "select public.perform_daily_check_in($1, $2::uuid) as r",
        ["k098-again", user.id],
      )).rows[0]!.r,
    );
    expect(again.already_checked_in).toBe(true);
    expect(again.gems_awarded).toBe(0);
  });
});
