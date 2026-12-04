-- K-042: leaderboards
-- 1. user_streaks.current_streak is only reset at the next check-in, so a user
--    who stopped checking in kept their streak on the boards forever. A
--    streak now counts only if the last check-in was within two days (one
--    day of grace for time zones).
-- 2. get_country_leaderboard (anon-callable) counted every check-in row ever
--    in gem_ledger on each call: a full-table scan that grows forever. It now
--    sums live streaks per country from user_streaks, which is small and
--    indexed, and matches what the columns are called (total/avg streak).

create or replace function public.leaderboard_streak_alive(p_last_check_in date)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_last_check_in is not null
     and p_last_check_in >= ((now() at time zone 'utc')::date - 2);
$$;

revoke all on function public.leaderboard_streak_alive(date) from public;
grant execute on function public.leaderboard_streak_alive(date) to anon, authenticated, service_role;

create or replace function public.get_global_leaderboard(
  p_limit  integer default 50,
  p_offset integer default 0
)
returns table (
  rank           bigint,
  user_id        uuid,
  display_name   text,
  avatar_url     text,
  country_code   text,
  current_streak integer,
  longest_streak integer
)
language sql
security definer
set search_path = ''
stable
as $$
  with page as (
    select
      p.id,
      coalesce(nullif(trim(p.display_name), ''), 'User') as display_name,
      p.avatar_url,
      p.country_code::text as country_code,
      s.current_streak,
      s.longest_streak,
      p.created_at
    from public.user_streaks s
    join public.profiles p on p.id = s.user_id
    where s.current_streak > 0
      and public.leaderboard_streak_alive(s.last_check_in_date)
      and coalesce(p.leaderboard_opt_out, false) = false
    order by s.current_streak desc, s.longest_streak desc, p.created_at asc
    limit greatest(coalesce(p_limit, 50), 0)
    offset greatest(coalesce(p_offset, 0), 0)
  )
  select
    (
      select count(*)::bigint
      from public.user_streaks s2
      join public.profiles p2 on p2.id = s2.user_id
      where s2.current_streak > 0
        and public.leaderboard_streak_alive(s2.last_check_in_date)
        and coalesce(p2.leaderboard_opt_out, false) = false
        and (
          s2.current_streak > page.current_streak
          or (
            s2.current_streak = page.current_streak
            and s2.longest_streak > page.longest_streak
          )
          or (
            s2.current_streak = page.current_streak
            and s2.longest_streak = page.longest_streak
            and p2.created_at < page.created_at
          )
        )
    ) + 1 as rank,
    page.id,
    page.display_name,
    page.avatar_url,
    page.country_code,
    page.current_streak,
    page.longest_streak
  from page;
$$;

revoke all on function public.get_global_leaderboard(integer, integer)
  from public, anon, authenticated;
grant execute on function public.get_global_leaderboard(integer, integer)
  to service_role;

create or replace function public.get_user_rank()
returns jsonb
language plpgsql
security definer
set search_path = ''
stable
as $$
declare
  v_uid     uuid := auth.uid();
  v_streak  integer;
  v_longest integer;
  v_created timestamptz;
  v_rank    bigint;
  v_total   bigint;
  v_opt_out boolean;
  v_last    date;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = 'P0001';
  end if;

  select s.current_streak, s.longest_streak, p.created_at, coalesce(p.leaderboard_opt_out, false), s.last_check_in_date
    into v_streak, v_longest, v_created, v_opt_out, v_last
  from public.user_streaks s
  join public.profiles p on p.id = s.user_id
  where s.user_id = v_uid;

  v_streak := coalesce(v_streak, 0);
  v_longest := coalesce(v_longest, 0);
  -- K-042: a streak with no recent check-in is over, whatever the column says.
  if not public.leaderboard_streak_alive(v_last) then
    v_streak := 0;
  end if;

  select count(*) into v_total
  from public.user_streaks s
  join public.profiles p on p.id = s.user_id
  where s.current_streak > 0
    and public.leaderboard_streak_alive(s.last_check_in_date)
    and coalesce(p.leaderboard_opt_out, false) = false;

  if v_opt_out or v_streak <= 0 then
    return jsonb_build_object(
      'rank', null,
      'current_streak', v_streak,
      'total_ranked', v_total
    );
  end if;

  select count(*) + 1 into v_rank
  from public.user_streaks s
  join public.profiles p on p.id = s.user_id
  where s.current_streak > 0
    and public.leaderboard_streak_alive(s.last_check_in_date)
    and coalesce(p.leaderboard_opt_out, false) = false
    and (
      s.current_streak > v_streak
      or (s.current_streak = v_streak and s.longest_streak > v_longest)
      or (
        s.current_streak = v_streak
        and s.longest_streak = v_longest
        and p.created_at < v_created
      )
    );

  return jsonb_build_object(
    'rank', v_rank,
    'current_streak', v_streak,
    'total_ranked', v_total
  );
end;
$$;

create or replace function public.get_country_leaderboard(
  p_limit integer default 100
)
returns table (
  rank         bigint,
  country_code text,
  total_streak bigint,
  user_count   bigint,
  avg_streak   numeric
)
language sql
security definer
set search_path = ''
stable
as $$
  with live as (
    select
      p.country_code::text as country_code,
      sum(s.current_streak)::bigint as total_streak,
      count(*)::bigint as user_count
    from public.user_streaks s
    join public.profiles p on p.id = s.user_id
    where s.current_streak > 0
      and public.leaderboard_streak_alive(s.last_check_in_date)
      and coalesce(p.leaderboard_opt_out, false) = false
      and p.country_code is not null
    group by p.country_code
  )
  select
    rank() over (order by l.total_streak desc, l.user_count desc) as rank,
    l.country_code,
    l.total_streak,
    l.user_count,
    round(case when l.user_count > 0 then l.total_streak::numeric / l.user_count else 0 end, 1) as avg_streak
  from live l
  order by rank
  limit least(greatest(coalesce(p_limit, 100), 1), 250);
$$;

revoke all on function public.get_country_leaderboard(integer) from public;
grant execute on function public.get_country_leaderboard(integer)
  to anon, authenticated, service_role;

notify pgrst, 'reload schema';
