-- K-121: freezies (streak freezes) for gems in the market. Until now they came
-- only from the daily chest and gifts. Offers are fixed here, not by the
-- client: one for 200 gems, three for 500. A user holds at most 5, so a
-- streak cannot be bought outright.
--
-- The gem spend and the freezie grant happen in one transaction. The
-- idempotency key belongs to one purchase attempt: a retry with the same key
-- finds the spend already made and grants nothing again.

create or replace function public.buy_freezies(
  p_user_id         uuid,
  p_offer           text,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_max_held   constant integer := 5;
  v_count      integer;
  v_price      integer;
  v_held       integer;
  v_spend      jsonb;
  v_freezies   integer;
  v_spend_type public.gem_transaction_type;
  v_label      text;
begin
  perform public.require_service_role();

  if p_user_id is null then
    raise exception 'user_id is required' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_idempotency_key), '') = '' then
    raise exception 'idempotency_key is required' using errcode = 'P0001';
  end if;

  case p_offer
    when 'single' then v_count := 1; v_price := 200;
    when 'triple' then v_count := 3; v_price := 500;
    else raise exception 'Unknown freezie offer' using errcode = 'P0001';
  end case;

  perform pg_advisory_xact_lock(hashtext('market:' || p_user_id::text)::bigint);

  -- A retry of a purchase that already went through: report, grant nothing.
  if exists (select 1 from public.gem_ledger where idempotency_key = p_idempotency_key) then
    return jsonb_build_object(
      'duplicate', true,
      'gem_balance', (select coalesce(gem_balance, 0) from public.user_kai_state where user_id = p_user_id),
      'freezie_balance', (select coalesce(freezie_balance, 0) from public.user_streaks where user_id = p_user_id)
    );
  end if;

  select coalesce(freezie_balance, 0) into v_held
  from public.user_streaks where user_id = p_user_id;

  if coalesce(v_held, 0) + v_count > c_max_held then
    raise exception 'Freezie limit reached' using errcode = 'P0001';
  end if;

  -- K-011: pick an enum label that exists on this database.
  select e.enumlabel into v_label
  from pg_catalog.pg_enum e
  join pg_catalog.pg_type t on e.enumtypid = t.oid
  join pg_catalog.pg_namespace n on t.typnamespace = n.oid
  where n.nspname = 'public'
    and t.typname = 'gem_transaction_type'
    and e.enumlabel in ('market_purchase', 'debit')
  order by case e.enumlabel when 'market_purchase' then 1 else 2 end
  limit 1;
  if v_label is null then
    raise exception 'No compatible gem transaction type' using errcode = 'P0001';
  end if;
  v_spend_type := v_label::public.gem_transaction_type;

  v_spend := public.spend_gems(
    p_user_id,
    v_price,
    v_spend_type,
    'Freezie x' || v_count::text,
    p_idempotency_key,
    jsonb_build_object('offer', p_offer, 'freezies', v_count)
  );

  v_freezies := public.grant_freezie(p_user_id, v_count);

  return jsonb_build_object(
    'duplicate', false,
    'gem_balance', (v_spend->>'balance')::bigint,
    'freezie_balance', v_freezies
  );
end;
$$;

revoke all on function public.buy_freezies(uuid, text, text) from public, anon, authenticated;
grant execute on function public.buy_freezies(uuid, text, text) to service_role;

notify pgrst, 'reload schema';
