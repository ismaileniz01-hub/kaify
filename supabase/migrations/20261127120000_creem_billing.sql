-- Creem (Merchant of Record) billing mirror.
--
-- Kaify Ai moves new purchases from Paddle to Creem. The Paddle mirror tables
-- stay untouched for existing subscribers; Creem state lives in its own tables
-- so the two providers never share primary keys or the one-customer-per-user
-- index. Rows are written only by the service role from verified webhooks;
-- users can read their own rows. billing_events (provider_event_id claim) is
-- shared: Creem event ids (evt_...) never collide with Paddle ids.
--
-- Idempotent and schema-shape agnostic (safe to run by hand in the SQL editor).

create table if not exists public.creem_customers (
  customer_id text primary key,
  user_id uuid references public.profiles (id) on delete set null,
  email text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists creem_customers_user_id_uidx
  on public.creem_customers (user_id)
  where user_id is not null;

create table if not exists public.creem_subscriptions (
  subscription_id text primary key,
  customer_id text not null references public.creem_customers (customer_id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null,
  status text not null,
  product_id text not null default '',
  current_period_end timestamptz,
  canceled_at timestamptz,
  last_event_id text,
  last_event_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists creem_subscriptions_user_id_idx
  on public.creem_subscriptions (user_id);
create index if not exists creem_subscriptions_customer_id_idx
  on public.creem_subscriptions (customer_id);
create index if not exists creem_subscriptions_status_idx
  on public.creem_subscriptions (status);

alter table public.creem_customers enable row level security;
alter table public.creem_subscriptions enable row level security;

drop policy if exists creem_customers_select_own on public.creem_customers;
create policy creem_customers_select_own
  on public.creem_customers
  for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists creem_subscriptions_select_own on public.creem_subscriptions;
create policy creem_subscriptions_select_own
  on public.creem_subscriptions
  for select
  to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.creem_customers from anon;
revoke insert, update, delete on public.creem_customers from authenticated;
grant select on public.creem_customers to authenticated;

revoke all on public.creem_subscriptions from anon;
revoke insert, update, delete on public.creem_subscriptions from authenticated;
grant select on public.creem_subscriptions to authenticated;

-- Webhooks and account deletion write through the service role.
grant all on table public.creem_customers to service_role;
grant all on table public.creem_subscriptions to service_role;

comment on table public.creem_customers is
  'Creem customer mirror (customer portal, cancel on account delete). Written by verified webhooks only.';
comment on table public.creem_subscriptions is
  'Creem subscription mirror — fulfillment source alongside profiles.tier.';

notify pgrst, 'reload schema';
