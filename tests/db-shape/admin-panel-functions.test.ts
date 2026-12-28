/** Admin panel database functions: user search and the support inbox. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asRole, bootSupabaseLike, createAuthUser, type ShapeDb } from "./helpers/pglite-supabase";

const ADA = "30000000-0000-4000-8000-0000000000c1";
const BEN = "30000000-0000-4000-8000-0000000000c2";

describe("admin panel functions", () => {
  let s: ShapeDb;
  const search = (query: string) =>
    asRole(s.db, "service_role", ADA, async () =>
      (await s.db.query<{ id: string }>("select id from public.admin_search_users($1)", [query])).rows.map((r) => r.id),
    );

  beforeAll(async () => {
    s = await bootSupabaseLike();
    await createAuthUser(s.db, ADA, "ada.love@db-shape.test");
    await createAuthUser(s.db, BEN, "ben@db-shape.test");
    await s.db.query("update public.profiles set display_name = case id when $1 then 'Ada 100%' else 'Ben_x' end where id in ($1, $2)", [ADA, BEN]);
  }, 60_000);

  afterAll(async () => {
    await s?.db.close();
  });

  it("finds by name, part of the e-mail and id", async () => {
    expect(await search("ada")).toEqual([ADA]);
    expect(await search("LOVE@db")).toEqual([ADA]);
    expect(await search(BEN)).toEqual([BEN]);
    expect((await search("db-shape")).sort()).toEqual([ADA, BEN]);
  });

  it("takes % and _ as typed, and needs two letters", async () => {
    expect(await search("%%")).toEqual([]);
    expect(await search("0%")).toEqual([ADA]);
    expect(await search("n_x")).toEqual([BEN]);
    expect(await search("a")).toEqual([]);
  });

  it("inbox: open talks before closed ones, with who wrote last", async () => {
    await s.db.exec(`
      insert into public.support_tickets (id, user_id, subject, status, updated_at) values
        ('50000000-0000-4000-8000-000000000001', '${ADA}', 'app', 'closed', now()),
        ('50000000-0000-4000-8000-000000000002', '${BEN}', 'payment', 'open', now() - interval '3 days');
      insert into public.support_messages (ticket_id, sender, body, created_at) values
        ('50000000-0000-4000-8000-000000000001', 'admin', 'done', now()),
        ('50000000-0000-4000-8000-000000000002', 'admin', 'first', now() - interval '4 days'),
        ('50000000-0000-4000-8000-000000000002', 'user', 'second', now() - interval '3 days');`);
    const rows = await asRole(s.db, "service_role", ADA, async () =>
      (await s.db.query("select user_name, last_message, last_sender from public.admin_list_support_inbox(1)")).rows,
    );
    expect(rows).toEqual([{ user_name: "Ben_x", last_message: "second", last_sender: "user" }]);
  });

  it("members and visitors cannot call them", async () => {
    for (const role of ["authenticated", "anon"] as const) {
      for (const call of ["admin_search_users('ada')", "admin_list_support_inbox(5)"]) {
        await expect(asRole(s.db, role, ADA, () => s.db.query(`select * from public.${call}`))).rejects.toThrow(/permission denied/);
      }
    }
  });
});
