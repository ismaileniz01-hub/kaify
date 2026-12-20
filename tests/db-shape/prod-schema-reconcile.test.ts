/**
 * 20261220150000_prod_schema_reconcile: the daily drift check showed
 * production without what earlier migrations meant to create. On the legacy
 * shape this suite first puts those production differences back (four-goal
 * check, cascading reply foreign key, the old two-argument purchase function,
 * missing indexes), then runs the reconcile migration on top, the way it
 * lands in production.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  SHAPES,
  bootSupabaseLike,
  createAuthUser,
  type ShapeDb,
} from "./helpers/pglite-supabase";

const RECONCILE = "20261220150000";
const USER = "70000000-0000-4000-8000-000000000001";
const ASK = "71000000-0000-4000-8000-000000000001";
const REPLY = "71000000-0000-4000-8000-000000000002";

const PRODUCTION_DRIFT = `
alter table public.user_settings drop constraint if exists user_settings_primary_goal_check;
alter table public.user_settings add constraint user_settings_primary_goal_check
  check (primary_goal is null or primary_goal = any (array['lose_weight','build_muscle','stay_fit','endurance']));
alter table public.chat_messages drop constraint if exists chat_messages_reply_to_message_id_fkey;
alter table public.chat_messages add constraint chat_messages_reply_to_message_id_fkey
  foreign key (reply_to_message_id) references public.chat_messages (id) on delete cascade;
drop index if exists public.idx_profiles_tier;
drop index if exists public.idx_gem_ledger_user_created;
drop index if exists public.billing_events_created_at_idx;
create function public.purchase_market_item(p_user_id uuid, p_item_id text)
  returns jsonb language sql security definer set search_path = '' as $$ select '{}'::jsonb $$;
`;

describe.each(SHAPES)("production schema reconcile on the $name shape", ({ legacy }) => {
  let s: ShapeDb;

  beforeAll(async () => {
    s = await bootSupabaseLike({
      legacy,
      legacyBefore: RECONCILE,
      afterLegacyConversion: async (db) => {
        await db.exec(PRODUCTION_DRIFT);
      },
    });
    await createAuthUser(s.db, USER, "reconcile@db-shape.test");
  }, 60_000);

  afterAll(async () => {
    await s?.db.close();
  });

  it("applies every migration", () => {
    expect(s.failed).toEqual([]);
  });

  it("accepts the recomposition goal", async () => {
    await s.db.query(
      `insert into public.user_settings (user_id, primary_goal) values ($1, 'recomposition')
       on conflict (user_id) do update set primary_goal = excluded.primary_goal`,
      [USER],
    );
    const row = await s.db.query<{ g: string }>("select primary_goal as g from public.user_settings where user_id = $1", [USER]);
    expect(row.rows[0]?.g).toBe("recomposition");
    await expect(
      s.db.query("update public.user_settings set primary_goal = 'not_a_goal' where user_id = $1", [USER]),
    ).rejects.toThrow();
  });

  it("deleting a message keeps the coach reply to it", async () => {
    const msg = (id: string, sender: string, replyTo: string | null) =>
      s.db.query(
        `insert into public.chat_messages (id, user_id, coach_id, thread_type, sender, message_type, content, reply_to_message_id)
         values ($1, $2, 'maya', 'direct', $3, 'text', 'hi', $4)`,
        [id, USER, sender, replyTo],
      );
    await msg(ASK, "user", null);
    await msg(REPLY, "coach", ASK);
    await s.db.query("delete from public.chat_messages where id = $1", [ASK]);
    const left = await s.db.query<{ r: string | null }>(
      "select reply_to_message_id::text as r from public.chat_messages where id = $1",
      [REPLY],
    );
    expect(left.rows).toHaveLength(1);
    expect(left.rows[0]?.r).toBeNull();
  });

  it("has the indexes and no two-argument purchase function", async () => {
    const idx = await s.db.query<{ n: string }>(
      `select indexname as n from pg_indexes where schemaname = 'public'
       and indexname in ('idx_profiles_tier', 'idx_gem_ledger_user_created', 'billing_events_created_at_idx')`,
    );
    expect(idx.rows.map((r) => r.n).sort()).toEqual([
      "billing_events_created_at_idx",
      "idx_gem_ledger_user_created",
      "idx_profiles_tier",
    ]);
    const fn = await s.db.query<{ n: number }>(
      `select count(*)::int as n from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
       where ns.nspname = 'public' and p.proname = 'purchase_market_item' and p.pronargs = 2`,
    );
    expect(fn.rows[0]?.n).toBe(0);
  });
});
