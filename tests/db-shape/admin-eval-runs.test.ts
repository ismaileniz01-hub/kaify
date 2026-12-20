/** 20261220160000: coach eval runs from the admin page, one at a time, service role only. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asRole, bootSupabaseLike, type ShapeDb } from "./helpers/pglite-supabase";

describe("admin_eval_runs", () => {
  let s: ShapeDb;

  beforeAll(async () => {
    s = await bootSupabaseLike();
  }, 60_000);

  afterAll(async () => {
    await s?.db.close();
  });

  it("allows only one running eval", async () => {
    await asRole(s.db, "service_role", null, () => s.db.query("insert into public.admin_eval_runs (total) values (104)"));
    await expect(
      asRole(s.db, "service_role", null, () => s.db.query("insert into public.admin_eval_runs (total) values (104)")),
    ).rejects.toThrow(/duplicate|unique/i);
    await asRole(s.db, "service_role", null, () =>
      s.db.query("update public.admin_eval_runs set status = 'done', finished_at = now()"),
    );
    await asRole(s.db, "service_role", null, () => s.db.query("insert into public.admin_eval_runs (total) values (104)"));
  });

  it("is closed to signed-in users", async () => {
    await expect(
      asRole(s.db, "authenticated", "10000000-0000-4000-8000-000000000001", () =>
        s.db.query("select * from public.admin_eval_runs"),
      ),
    ).rejects.toThrow(/permission denied/i);
  });
});
