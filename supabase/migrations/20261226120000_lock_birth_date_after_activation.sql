-- Audit 2026-12-26: after onboarding a signed-in user could still change
-- profiles.birth_date through PostgREST with their own JWT (only the 16+
-- bound applied). A 16-17 year old could move the date past 18 and leave the
-- under-18 protections (Haiku body scans, photo deletion, minor defaults).
--
-- Once the profile is ACTIVE and has a birth date, client roles keep the old
-- value; the service role (support) can still correct it. Signup and the
-- onboarding form run before ACTIVE, so a typo there can still be fixed.
-- Every column is read through to_jsonb so the trigger also runs on the
-- legacy production shape (see 20261126120000).

create or replace function public.lock_profile_birth_date()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_old jsonb := to_jsonb(old);
  v_new jsonb := to_jsonb(new);
begin
  if auth.role() = 'service_role'
     or current_user not in ('anon', 'authenticated') then
    return new;
  end if;

  if (v_old ->> 'birth_date') is not null
     and upper(coalesce(v_old ->> 'onboarding_status', '')) = 'ACTIVE'
     and (v_new -> 'birth_date') is distinct from (v_old -> 'birth_date') then
    new := jsonb_populate_record(
      new,
      jsonb_build_object('birth_date', v_old -> 'birth_date')
    );
  end if;

  return new;
end;
$$;

revoke all on function public.lock_profile_birth_date() from public, anon, authenticated;

drop trigger if exists lock_profile_birth_date on public.profiles;
create trigger lock_profile_birth_date
  before update on public.profiles
  for each row execute function public.lock_profile_birth_date();

notify pgrst, 'reload schema';
