-- K-122: alternate app icons for gems. The market sells six icons (four
-- coaches, Midnight and Golden Legend); the classic icon is free. Prices are
-- fixed here, not by the client. Owning an icon is per account; which icon
-- a phone shows is a setting of that phone, so it is not stored here.
--
-- The gem spend and the grant happen in one transaction. Buying an icon the
-- user already owns charges nothing and reports it as a duplicate, so a
-- retried request is safe.

create table if not exists public.user_app_icons (
  user_id       uuid not null references public.profiles (id) on delete cascade,
  icon_id       text not null,
  purchased_at  timestamptz not null default now(),
  primary key (user_id, icon_id)
);

alter table public.user_app_icons enable row level security;

drop policy if exists "user_app_icons_select_own" on public.user_app_icons;
create policy "user_app_icons_select_own"
  on public.user_app_icons for select to authenticated
  using (user_id = auth.uid());

revoke all on public.user_app_icons from anon;
revoke insert, update, delete on public.user_app_icons from authenticated;
grant select on public.user_app_icons to authenticated;
-- The server (exports, account deletion, owned-icon reads) uses service_role.
grant all on table public.user_app_icons to service_role;

create or replace function public.buy_app_icon(
  p_user_id         uuid,
  p_icon_id         text,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_price      integer;
  v_spend      jsonb;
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

  case p_icon_id
    when 'kai'   then v_price := 500;
    when 'alex'  then v_price := 500;
    when 'maya'  then v_price := 500;
    when 'leo'   then v_price := 500;
    when 'night' then v_price := 750;
    when 'gold'  then v_price := 1200;
    else raise exception 'Unknown app icon' using errcode = 'P0001';
  end case;

  perform pg_advisory_xact_lock(hashtext('market:' || p_user_id::text)::bigint);

  -- Already owned (a retry, or a second tap): charge nothing.
  if exists (
    select 1 from public.user_app_icons
    where user_id = p_user_id and icon_id = p_icon_id
  ) then
    return jsonb_build_object(
      'duplicate', true,
      'icon_id', p_icon_id,
      'gem_balance', (select coalesce(gem_balance, 0) from public.user_kai_state where user_id = p_user_id)
    );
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
    'App icon: ' || p_icon_id,
    p_idempotency_key,
    jsonb_build_object('iconId', p_icon_id)
  );

  -- The key paid for something earlier: never grant the icon for free.
  if coalesce((v_spend->>'duplicate')::boolean, false) then
    raise exception 'Purchase key already used' using errcode = 'P0001';
  end if;

  insert into public.user_app_icons (user_id, icon_id)
  values (p_user_id, p_icon_id);

  return jsonb_build_object(
    'duplicate', false,
    'icon_id', p_icon_id,
    'gem_balance', (v_spend->>'balance')::bigint
  );
end;
$$;

revoke all on function public.buy_app_icon(uuid, text, text) from public, anon, authenticated;
grant execute on function public.buy_app_icon(uuid, text, text) to service_role;

notify pgrst, 'reload schema';
