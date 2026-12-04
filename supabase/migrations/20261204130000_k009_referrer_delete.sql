-- K-009: profiles.referred_by_code -> profiles.referral_code had no ON DELETE
-- action, so deleting any user who had invited someone failed with 23503,
-- after the app had already cancelled the subscription and removed the avatar.
--
-- 1. The FK clears the invitee's link (ON DELETE SET NULL). The constraint is
--    found by column, not name; where no FK exists (legacy production) none
--    is added.
-- 2. protect_profile_columns lets that cascade through (body = 20261203120000
--    with only the referred_by_code line changed).
-- 3. account_delete_preflight(uuid): tries the delete and always rolls it
--    back, returning the blocking integrity error (or null) so the app can
--    stop before any irreversible side effect.

do $$
declare
  v_con record;
  v_dropped integer := 0;
begin
  for v_con in
    select c.conname
    from pg_constraint c
    join pg_attribute a
      on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
    where c.conrelid = 'public.profiles'::regclass
      and c.contype = 'f'
      and a.attname = 'referred_by_code'
  loop
    execute format('alter table public.profiles drop constraint %I', v_con.conname);
    v_dropped := v_dropped + 1;
  end loop;

  -- Only rebuild the FK where one existed: the legacy production shape never
  -- had it (no delete blocker there), and adding one would need a unique
  -- referral_code that shape may not guarantee.
  if v_dropped > 0 then
    alter table public.profiles
      add constraint profiles_referred_by_code_fkey
      foreign key (referred_by_code) references public.profiles (referral_code)
      on delete set null
      on update cascade;
  end if;
end;
$$;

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
  -- K-009: the FK's ON DELETE SET NULL may clear the link once the inviter's
  -- profile is gone. The referential action runs as the table owner; a client
  -- role (which RLS also blinds to other profiles) never gets this path.
  if not (
    current_user not in ('anon', 'authenticated')
    and new.referred_by_code is null
    and old.referred_by_code is not null
    and not exists (
      select 1 from public.profiles p where p.referral_code = old.referred_by_code
    )
  ) then
    new.referred_by_code := old.referred_by_code;
  end if;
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

create or replace function public.account_delete_preflight(p_user_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    delete from auth.users where id = p_user_id;
    raise exception 'kaify_account_delete_preflight_ok' using errcode = 'P0001';
  exception
    when others then
      if sqlerrm = 'kaify_account_delete_preflight_ok' then
        return null;
      end if;
      -- Only integrity errors (class 23: FK, check, unique ...) are real
      -- blockers; anything else (e.g. no privilege on auth.users) must not
      -- stop a user from deleting their account.
      if left(sqlstate, 2) = '23' then
        return sqlstate || ': ' || sqlerrm;
      end if;
      return null;
  end;
end;
$$;

revoke all on function public.account_delete_preflight(uuid) from public, anon, authenticated;
grant execute on function public.account_delete_preflight(uuid) to service_role;

notify pgrst, 'reload schema';
