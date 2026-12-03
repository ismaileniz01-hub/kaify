-- K-021: a signed-in user can write through PostgREST with their own JWT and
-- skip the API's zod validation (200 KB names reaching the public leaderboard
-- and AI prompts, an 8-year-old birth date, thousands of support tickets).
--
-- 1. profiles: a BEFORE trigger applies the API bounds to every write.
--    Free text is truncated (never fails, so signup from long OAuth metadata
--    still works); numbers and birth dates are refused only when the value
--    changes, so existing rows never block unrelated updates. Every column is
--    read through to_jsonb so the trigger runs on the legacy production shape
--    as well as the migration-only one (see 20261126120000).
-- 2. support_tickets / support_messages: the app writes them only with the
--    service role (lib/services/support.service.ts); users keep read access.

create or replace function public.bound_profile_values()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_new   jsonb := to_jsonb(new);
  v_old   jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end;
  v_patch jsonb := '{}'::jsonb;
  v_col   text;
  v_max   int;
  v_num   numeric;
  v_min   numeric;
  v_max_num numeric;
  v_date  date;
begin
  -- Free text: cap at the API's limits (lib/validations/profile.schema.ts).
  for v_col, v_max in
    select * from (values ('display_name', 80), ('full_name', 80), ('bio', 1000), ('city_name', 100)) t(c, m)
  loop
    if jsonb_typeof(v_new -> v_col) = 'string'
       and char_length(v_new ->> v_col) > v_max then
      v_patch := v_patch || jsonb_build_object(v_col, left(v_new ->> v_col, v_max));
    end if;
  end loop;
  if v_patch <> '{}'::jsonb then
    new := jsonb_populate_record(new, v_patch);
  end if;

  -- Numbers: refuse out-of-range values when they change.
  for v_col, v_min, v_max_num in
    select * from (values ('height_cm', 50::numeric, 280::numeric), ('weight_kg', 20, 500)) t(c, lo, hi)
  loop
    if jsonb_typeof(v_new -> v_col) = 'number'
       and (v_new -> v_col) is distinct from (v_old -> v_col) then
      v_num := (v_new ->> v_col)::numeric;
      if v_num < v_min or v_num > v_max_num then
        raise exception '% out of range', v_col using errcode = '23514';
      end if;
    end if;
  end loop;

  -- Birth date: 16+ (lib/compliance/age.ts) and plausible.
  if jsonb_typeof(v_new -> 'birth_date') = 'string'
     and (v_new -> 'birth_date') is distinct from (v_old -> 'birth_date') then
    v_date := (v_new ->> 'birth_date')::date;
    if v_date > (current_date - interval '16 years')::date or v_date < date '1900-01-01' then
      raise exception 'birth_date out of range' using errcode = '23514';
    end if;
  end if;

  if jsonb_typeof(v_new -> 'country_code') = 'string'
     and (v_new -> 'country_code') is distinct from (v_old -> 'country_code')
     and (v_new ->> 'country_code') !~ '^[A-Z]{2}$' then
    raise exception 'country_code out of range' using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function public.bound_profile_values() from public, anon, authenticated;

drop trigger if exists bound_profile_values on public.profiles;
create trigger bound_profile_values
  before insert or update on public.profiles
  for each row execute function public.bound_profile_values();

-- 2. Support: read-only for users.
drop policy if exists support_tickets_own on public.support_tickets;
drop policy if exists support_tickets_select_own on public.support_tickets;
create policy support_tickets_select_own
  on public.support_tickets
  for select
  using (user_id = (select auth.uid()));

drop policy if exists support_messages_insert_own on public.support_messages;

revoke insert, update, delete on table public.support_tickets from anon, authenticated;
revoke insert, update, delete on table public.support_messages from anon, authenticated;

notify pgrst, 'reload schema';
