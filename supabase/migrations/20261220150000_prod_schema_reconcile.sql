-- Brings production back in line with the repository where the daily drift
-- check (DB migrations workflow) shows production missing what earlier
-- migrations meant to create. Schema only: no row is changed or deleted.
-- Safe to run on the migration-only shape too, where every step is a no-op
-- in effect.

-- 1. "Lose fat and build muscle" (recomposition) is a valid goal since
--    20260807150000, but production still had the older four-goal check, so
--    saving that goal failed. Existing rows already satisfy the wider check.
alter table public.user_settings
  drop constraint if exists user_settings_primary_goal_check;

alter table public.user_settings
  add constraint user_settings_primary_goal_check
  check (
    primary_goal is null
    or primary_goal in (
      'lose_weight',
      'build_muscle',
      'recomposition',
      'stay_fit',
      'endurance'
    )
  ) not valid;

alter table public.user_settings
  validate constraint user_settings_primary_goal_check;

-- 2. Deleting a chat message must not delete the coach replies that answer
--    it (20260818134000): production still cascaded the delete.
alter table public.chat_messages
  drop constraint if exists chat_messages_reply_to_message_id_fkey;

alter table public.chat_messages
  add constraint chat_messages_reply_to_message_id_fkey
  foreign key (reply_to_message_id)
  references public.chat_messages (id)
  on delete set null
  not valid;

alter table public.chat_messages
  validate constraint chat_messages_reply_to_message_id_fkey;

-- 3. Indexes the repository has and production lacked.
create index if not exists idx_profiles_country on public.profiles (country_code);
create index if not exists idx_profiles_onboarding_status on public.profiles (onboarding_status);
create index if not exists idx_profiles_tier on public.profiles (tier);
create index if not exists idx_profiles_referred_by_code on public.profiles (referred_by_code);
create index if not exists idx_gem_ledger_user_created on public.gem_ledger (user_id, created_at desc);
create index if not exists billing_events_created_at_idx on public.billing_events (created_at);

-- 4. A pre-repository purchase function (no idempotency key, no auth check,
--    SECURITY DEFINER) was still in production next to the real one,
--    purchase_market_item(uuid, text, text). Nothing calls it.
drop function if exists public.purchase_market_item(uuid, text);

notify pgrst, 'reload schema';
