-- K-102: spend_gems treats a known idempotency key as a duplicate and charges
-- nothing, but purchase_market_item went on to insert the item. A genuine
-- retry of the same purchase already stops at 'Already owned', so a duplicate
-- here means the key belongs to an earlier spend (for example the item was
-- removed from the inventory and bought again): refuse it instead of granting
-- the item for free. Only the duplicate check differs from 20261126120000.

create or replace function public.purchase_market_item(
  p_user_id         uuid,
  p_item_id         text,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item        public.market_items%rowtype;
  v_spend       jsonb;
  v_owned       boolean;
  v_spend_type  public.gem_transaction_type;
  v_spend_label text;
begin
  if p_user_id is null then
    raise exception 'user_id is required' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_item_id), '') = '' then
    raise exception 'item_id is required' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_idempotency_key), '') = '' then
    raise exception 'idempotency_key is required' using errcode = 'P0001';
  end if;

  select * into v_item
  from public.market_items
  where id = p_item_id;

  if not found then
    raise exception 'Market item not found' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtext('market:' || p_user_id::text)::bigint);

  select exists (
    select 1 from public.user_market_inventory
    where user_id = p_user_id and item_id = p_item_id
  ) into v_owned;

  if v_owned then
    raise exception 'Already owned' using errcode = 'P0001';
  end if;

  -- K-011: never write an enum literal that may not exist on this database;
  -- pick the label as text and cast it at run time.
  select e.enumlabel into v_spend_label
  from pg_catalog.pg_enum e
  join pg_catalog.pg_type t on e.enumtypid = t.oid
  join pg_catalog.pg_namespace n on t.typnamespace = n.oid
  where n.nspname = 'public'
    and t.typname = 'gem_transaction_type'
    and e.enumlabel in ('market_purchase', 'debit')
  order by case e.enumlabel when 'market_purchase' then 1 else 2 end
  limit 1;

  if v_spend_label is null then
    raise exception 'No compatible gem transaction type' using errcode = 'P0001';
  end if;
  v_spend_type := v_spend_label::public.gem_transaction_type;

  v_spend := public.spend_gems(
    p_user_id,
    v_item.price,
    v_spend_type,
    'Aura: ' || v_item.name_key,
    p_idempotency_key,
    jsonb_build_object('itemId', p_item_id)
  );

  if coalesce((v_spend->>'duplicate')::boolean, false) then
    raise exception 'Purchase key already used' using errcode = 'P0001';
  end if;

  insert into public.user_market_inventory (user_id, item_id)
  values (p_user_id, p_item_id);

  insert into public.user_kai_state (user_id, active_aura)
  values (p_user_id, p_item_id)
  on conflict (user_id) do update
    set active_aura = excluded.active_aura,
        updated_at = now();

  return jsonb_build_object(
    'balance',     (v_spend->>'balance')::bigint,
    'item_id',     p_item_id,
    'active_aura', p_item_id,
    'applied',     v_spend->>'applied',
    'duplicate',   v_spend->>'duplicate'
  );
exception
  when unique_violation then
    raise exception 'Already owned' using errcode = 'P0001';
end;
$$;
revoke all on function public.purchase_market_item(uuid, text, text) from public, anon, authenticated;
grant execute on function public.purchase_market_item(uuid, text, text) to service_role;

notify pgrst, 'reload schema';
