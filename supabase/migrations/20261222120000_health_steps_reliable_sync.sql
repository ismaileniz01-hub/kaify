-- Step sync reliability (owner's picks, 2026-12-22).
--
-- 1. Health Connect gets its own source label. Older Android rows stay
--    'google_fit'; the analytics read takes the highest value per day across
--    sources, so the two labels never add up.
-- 2. Each row records the phone's time zone when the day was cut, so a day
--    synced while travelling keeps the boundary it was counted with.
-- 3. health_sync_tokens: one revocable credential per device for background
--    sync (iOS HealthKit background delivery, Android WorkManager). It can
--    only upload step counts. Only a SHA-256 hash is stored; only the service
--    role reads or writes it. Account deletion cascades.

alter table public.health_steps
  drop constraint if exists health_steps_source_check;
alter table public.health_steps
  add constraint health_steps_source_check
  check (source in ('healthkit', 'google_fit', 'health_connect', 'manual'));

alter table public.health_steps
  add column if not exists time_zone text
  check (time_zone is null or char_length(time_zone) between 1 and 64);

create table if not exists public.health_sync_tokens (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  platform      text not null check (platform in ('ios', 'android')),
  token_hash    text not null unique check (char_length(token_hash) = 64),
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz,
  revoked_at    timestamptz
);

create index if not exists idx_health_sync_tokens_user
  on public.health_sync_tokens (user_id);

alter table public.health_sync_tokens enable row level security;

revoke all on table public.health_sync_tokens from public, anon, authenticated;
grant select, insert, update, delete on table public.health_sync_tokens to service_role;

notify pgrst, 'reload schema';
