-- K-020: app.guard_bypass is set with is_local = true inside SECURITY DEFINER
-- RPCs, so it stays on until the transaction ends. A client statement later in
-- the same transaction (e.g. a pg_graphql multi-mutation) then ran with the
-- guard off. Honour the flag only while executing as a non-client role: inside
-- a SECURITY DEFINER function current_user is its owner; a direct client write
-- runs as anon/authenticated and keeps the guard on.
--
-- Body is 20261126120000 section 4 with only the bypass condition changed.

create or replace function public.protect_profile_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.role() = 'service_role'
     or (
       coalesce(current_setting('app.guard_bypass', true), '') = 'on'
       and current_user not in ('anon', 'authenticated')
     ) then
    return new;
  end if;

  new.id                    := old.id;
  new.role                  := old.role;
  new.onboarding_status     := old.onboarding_status;
  new.tier                  := old.tier;
  new.billing_cycle         := old.billing_cycle;
  new.tier_started_at       := old.tier_started_at;
  new.tier_expires_at       := old.tier_expires_at;
  new.referral_code         := old.referral_code;
  new.referred_by_code      := old.referred_by_code;
  new.team_chat_unlocked    := old.team_chat_unlocked;
  new.team_chat_unlocked_at := old.team_chat_unlocked_at;
  new.timezone              := old.timezone;
  new.timezone_updated_at   := old.timezone_updated_at;
  new.created_at            := old.created_at;

  -- K-011 (d): legacy production mirror of tier.
  if to_jsonb(new) ? 'subscription_tier' then
    new := jsonb_populate_record(
      new,
      jsonb_build_object('subscription_tier', to_jsonb(old) -> 'subscription_tier')
    );
  end if;

  return new;
end;
$$;

notify pgrst, 'reload schema';
