-- K-120: gems for real money. Consumable packs are bought in the App Store or
-- Google Play through RevenueCat; the server credits them from RevenueCat's
-- webhook or from a sync the app calls right after a purchase. Both paths go
-- through credit_gem_purchase, keyed on the store transaction id, so a
-- purchase is credited exactly once however many times it is reported.

alter type public.gem_transaction_type add value if not exists 'iap_purchase';

create table if not exists public.gem_purchases (
  store text not null check (store in ('app_store', 'play_store', 'test_store', 'other')),
  transaction_id text not null,
  user_id uuid references public.profiles (id) on delete set null,
  product_id text not null,
  gems integer not null check (gems > 0),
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

create index if not exists gem_purchases_user_id_idx
  on public.gem_purchases (user_id);

alter table public.gem_purchases enable row level security;

drop policy if exists gem_purchases_select_own on public.gem_purchases;
create policy gem_purchases_select_own
  on public.gem_purchases
  for select
  to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.gem_purchases from anon;
revoke insert, update, delete on public.gem_purchases from authenticated;
grant select on public.gem_purchases to authenticated;
grant all on table public.gem_purchases to service_role;

comment on table public.gem_purchases is
  'Gem packs bought in the App Store / Google Play (RevenueCat). Billing record — do not delete live rows.';

create or replace function public.credit_gem_purchase(
  p_user_id        uuid,
  p_store          text,
  p_transaction_id text,
  p_product_id     text,
  p_gems           integer,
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
  v_earn     jsonb;
  v_balance  bigint;
begin
  perform public.require_service_role();

  if p_user_id is null then
    raise exception 'user_id is required' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_transaction_id), '') = '' then
    raise exception 'transaction_id is required' using errcode = 'P0001';
  end if;
  if p_gems is null or p_gems <= 0 then
    raise exception 'Invalid gem amount' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtext('iap:' || p_store || ':' || p_transaction_id)::bigint);

  insert into public.gem_purchases (
    store, transaction_id, user_id, product_id, gems,
    environment, price, currency_code, source
  )
  values (
    p_store, p_transaction_id, p_user_id, p_product_id, p_gems,
    coalesce(p_environment, 'production'), p_price, p_currency_code, p_source
  )
  on conflict (store, transaction_id) do nothing
  returning true into v_inserted;

  if not coalesce(v_inserted, false) then
    select coalesce(gem_balance, 0) into v_balance
    from public.user_kai_state where user_id = p_user_id;
    return jsonb_build_object('applied', false, 'duplicate', true, 'gem_balance', coalesce(v_balance, 0));
  end if;

  v_earn := public.earn_gems(
    p_user_id,
    p_gems,
    'iap_purchase'::public.gem_transaction_type,
    'Gem pack +' || p_gems::text,
    'iap:' || p_store || ':' || p_transaction_id,
    jsonb_build_object('product_id', p_product_id, 'environment', p_environment)
  );

  return jsonb_build_object(
    'applied', true,
    'duplicate', false,
    'gem_balance', (v_earn->>'balance')::bigint
  );
end;
$$;

revoke all on function public.credit_gem_purchase(uuid, text, text, text, integer, text, numeric, text, text)
  from public, anon, authenticated;
grant execute on function public.credit_gem_purchase(uuid, text, text, text, integer, text, numeric, text, text)
  to service_role;

-- A refund keeps the ledger intact and marks the purchase; support decides on
-- any clawback by hand.
create or replace function public.mark_gem_purchase_refunded(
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
  update public.gem_purchases
  set status = 'refunded', refunded_at = coalesce(refunded_at, now())
  where store = p_store and transaction_id = p_transaction_id;
  get diagnostics v_n = row_count;
  return v_n > 0;
end;
$$;

revoke all on function public.mark_gem_purchase_refunded(text, text) from public, anon, authenticated;
grant execute on function public.mark_gem_purchase_refunded(text, text) to service_role;

notify pgrst, 'reload schema';
