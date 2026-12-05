/**
 * K-101: the per-schema default-privilege revoke could not remove the global
 * PUBLIC grant, so a newly created function was executable by anon.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bootSupabaseLike, type ShapeDb } from "./helpers/pglite-supabase";

describe("new functions are not PUBLIC-executable (K-101)", () => {
  let s: ShapeDb;

  beforeAll(async () => {
    s = await bootSupabaseLike();
    await s.db.exec("create function public.k101_probe() returns int language sql as 'select 1'");
  }, 60_000);

  afterAll(async () => {
    await s?.db.close();
  });

  const can = async (role: string) =>
    (await s.db.query<{ ok: boolean }>(
      "select has_function_privilege($1, 'public.k101_probe()', 'execute') as ok",
      [role],
    )).rows[0]!.ok;

  it("anon and authenticated cannot run it without a grant", async () => {
    expect(await can("anon")).toBe(false);
    expect(await can("authenticated")).toBe(false);
  });

  it("service_role still can", async () => {
    expect(await can("service_role")).toBe(true);
  });
});
