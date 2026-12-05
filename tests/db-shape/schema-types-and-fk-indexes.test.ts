/**
 * K-103: database.types.ts missed tables the migrations create, and three
 * foreign keys had no supporting index.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bootSupabaseLike, type ShapeDb } from "./helpers/pglite-supabase";

describe("schema matches its types and indexes (K-103)", () => {
  let s: ShapeDb;

  beforeAll(async () => {
    s = await bootSupabaseLike();
  }, 60_000);

  afterAll(async () => {
    await s?.db.close();
  });

  it("every table the migrations create is typed", async () => {
    const tables = (await s.db.query<{ t: string }>(
      "select table_name as t from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'",
    )).rows.map((row) => row.t);
    const types = readFileSync(join(process.cwd(), "lib/types/database.types.ts"), "utf8").replace(/\r\n/g, "\n");
    const untyped = tables.filter((table) => !types.includes(`\n      ${table}: {\n        Row:`));
    expect(untyped).toEqual([]);
  });

  it("every foreign key has an index that starts with its columns", async () => {
    const unindexed = (await s.db.query<{ fk: string }>(`
      select c.conrelid::regclass::text || ' (' || c.conname || ')' as fk
      from pg_constraint c
      where c.contype = 'f'
        and c.connamespace = 'public'::regnamespace
        and not exists (
          select 1 from pg_index i
          where i.indrelid = c.conrelid
            and (i.indkey::int2[])[0:cardinality(c.conkey) - 1] @> c.conkey
            and c.conkey @> (i.indkey::int2[])[0:cardinality(c.conkey) - 1]
        )`)).rows.map((row) => row.fk);
    expect(unindexed).toEqual([]);
  });
});
