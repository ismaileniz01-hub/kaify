-- A Freezie for real money ($0.99): a consumable bought in the App Store or
-- Google Play through RevenueCat, credited like gem packs (K-120) from the
-- webhook or the post-purchase sync, keyed on the store transaction id so a
-- purchase is credited exactly once.

create table if not exists public.freezie_purchases (
  store text not null check (store in ('app_store', 'play_store', 'test_store', 'other')),
  transaction_id text not null,
  user_id uuid references public.profiles (id) on delete set null,
  product_id text not null,
  freezies integer not null check (freezies > 0),
  environment text not null default 'production'
    check (environment in ('production', 'sandbox')),
  price numeric(12, 2),
  currency_code text,
  source text not null check (source in ('webhook', 'sync')),
  status text not null default 'completed'
    check (status in ('completed', 'refunded')),
  refunded_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (store, transaction_id)
);

create index if not exists freezie_purchases_user_id_idx
  on public.freezie_purchases (user_id);

alter table public.freezie_purchases enable row level security;

drop policy if exists freezie_purchases_select_own on public.freezie_purchases;
create policy freezie_purchases_select_own
  on public.freezie_purchases
  for select
  to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.freezie_purchases from anon;
revoke insert, update, delete on public.freezie_purchases from authenticated;
grant select on public.freezie_purchases to authenticated;
grant all on table public.freezie_purchases to service_role;

comment on table public.freezie_purchases is
  'Freezies bought in the App Store / Google Play (RevenueCat). Billing record — do not delete live rows.';

create or replace function public.credit_freezie_purchase(
  p_user_id        uuid,
  p_store          text,
  p_transaction_id text,
  p_product_id     text,
  p_freezies       integer,
  p_environment    text,
  p_price          numeric,
  p_currency_code  text,
  p_source         text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inserted boolean := false;
  v_balance  integer;
begin
  perform public.require_service_role();

  if p_user_id is null then
    raise exception 'user_id is required' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_transaction_id), '') = '' then
    raise exception 'transaction_id is required' using errcode = 'P0001';
  end if;
  if p_freezies is null or p_freezies <= 0 then
    raise exception 'Invalid freezie amount' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtext('iap:' || p_store || ':' || p_transaction_id)::bigint);

  insert into public.freezie_purchases (
    store, transaction_id, user_id, product_id, freezies,
    environment, price, currency_code, source
  )
  values (
    p_store, p_transaction_id, p_user_id, p_product_id, p_freezies,
    coalesce(p_environment, 'production'), p_price, p_currency_code, p_source
  )
  on conflict (store, transaction_id) do nothing
  returning true into v_inserted;

  if not coalesce(v_inserted, false) then
    select coalesce(freezie_balance, 0) into v_balance
    from public.user_streaks where user_id = p_user_id;
    return jsonb_build_object('applied', false, 'duplicate', true, 'freezie_balance', coalesce(v_balance, 0));
  end if;

  -- Paid for, so credited even above the gem shop's hold limit.
  v_balance := public.grant_freezie(p_user_id, p_freezies);

  return jsonb_build_object('applied', true, 'duplicate', false, 'freezie_balance', v_balance);
end;
$$;

revoke all on function public.credit_freezie_purchase(uuid, text, text, text, integer, text, numeric, text, text)
  from public, anon, authenticated;
grant execute on function public.credit_freezie_purchase(uuid, text, text, text, integer, text, numeric, text, text)
  to service_role;

-- A refund marks the purchase; support decides on any clawback by hand.
create or replace function public.mark_freezie_purchase_refunded(
  p_store          text,
  p_transaction_id text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n integer;
begin
  perform public.require_service_role();
  update public.freezie_purchases
  set status = 'refunded', refunded_at = coalesce(refunded_at, now())
  where store = p_store and transaction_id = p_transaction_id;
  get diagnostics v_n = row_count;
  return v_n > 0;
end;
$$;

revoke all on function public.mark_freezie_purchase_refunded(text, text) from public, anon, authenticated;
grant execute on function public.mark_freezie_purchase_refunded(text, text) to service_role;

notify pgrst, 'reload schema';
