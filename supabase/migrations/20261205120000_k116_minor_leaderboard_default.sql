-- K-116: the leaderboard was on by default for everyone, including 16-17 year
-- olds. A profile whose birth date makes the user under 18 is hidden from the
-- leaderboards when the birth date is set (onboarding) or changed. The user
-- can still opt in later in settings: the trigger only fires on birth_date.

create or replace function public.profiles_minor_leaderboard_default()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.birth_date is not null
     and new.birth_date > (current_date - interval '18 years')
     and (tg_op = 'INSERT' or old.birth_date is distinct from new.birth_date)
  then
    new.leaderboard_opt_out := true;
  end if;
  return new;
end;
$$;

revoke all on function public.profiles_minor_leaderboard_default() from public, anon, authenticated;

drop trigger if exists profiles_minor_leaderboard_default on public.profiles;
create trigger profiles_minor_leaderboard_default
  before insert or update of birth_date on public.profiles
  for each row execute function public.profiles_minor_leaderboard_default();

-- Existing minors: hide them once. (Production: apply with the owner's OK.)
do $$
begin
  perform set_config('app.guard_bypass', 'on', true);
  update public.profiles
     set leaderboard_opt_out = true
   where birth_date is not null
     and birth_date > (current_date - interval '18 years')
     and coalesce(leaderboard_opt_out, false) = false;
end;
$$;
