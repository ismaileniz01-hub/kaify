-- K-006: the first write of a day created analytics_daily with the table
-- defaults (2100 kcal, 150 g protein, 2.5 L water, 5 workouts), so personal
-- goals reverted on day two. Every writer now creates the day row through
-- analytics_daily_ensure_row, which starts it from the user's most recent
-- earlier row. Explicit goal patches still win (they are applied afterwards).

create or replace function public.analytics_daily_ensure_row(
  p_user_id uuid,
  p_entry_date date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inserted integer;
begin
  insert into public.analytics_daily (user_id, entry_date)
  values (p_user_id, p_entry_date)
  on conflict (user_id, entry_date) do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return;
  end if;

  update public.analytics_daily d
  set
    calorie_goal             = prev.calorie_goal,
    maintenance_calorie_goal = prev.maintenance_calorie_goal,
    workouts_target          = prev.workouts_target,
    water_goal_liters        = prev.water_goal_liters,
    protein_goal_g           = prev.protein_goal_g,
    carbs_goal_g             = prev.carbs_goal_g,
    fat_goal_g               = prev.fat_goal_g
  from (
    select calorie_goal, maintenance_calorie_goal, workouts_target, water_goal_liters,
           protein_goal_g, carbs_goal_g, fat_goal_g
    from public.analytics_daily
    where user_id = p_user_id
      and entry_date < p_entry_date
    order by entry_date desc
    limit 1
  ) prev
  where d.user_id = p_user_id
    and d.entry_date = p_entry_date;
end;
$$;

revoke all on function public.analytics_daily_ensure_row(uuid, date)
  from public, anon, authenticated;
grant execute on function public.analytics_daily_ensure_row(uuid, date)
  to service_role;

create or replace function public.upsert_analytics_daily(
  p_user_id uuid,
  p_entry_date date,
  p_patch jsonb
)
returns public.analytics_daily
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.analytics_daily;
  v_date date := coalesce(p_entry_date, (timezone('utc', now()))::date);
begin
  perform public.analytics_daily_ensure_row(p_user_id, v_date);

  update public.analytics_daily
  set
    weight_kg = coalesce(
      public.analytics_safe_numeric(p_patch->>'weight_kg', 20, 500),
      weight_kg
    ),
    calories_consumed = coalesce(
      public.analytics_safe_numeric(p_patch->>'calories_consumed', 0, 20000)::integer,
      calories_consumed
    ),
    calories_burned = coalesce(
      public.analytics_safe_numeric(p_patch->>'calories_burned', 0, 20000)::integer,
      calories_burned
    ),
    calorie_goal = coalesce(
      public.analytics_safe_numeric(p_patch->>'calorie_goal', 500, 20000)::integer,
      calorie_goal
    ),
    workouts_completed = coalesce(
      public.analytics_safe_numeric(p_patch->>'workouts_completed', 0, 30),
      workouts_completed
    ),
    workouts_target = coalesce(
      public.analytics_safe_numeric(p_patch->>'workouts_target', 0, 30)::integer,
      workouts_target
    ),
    water_liters = coalesce(
      public.analytics_safe_numeric(p_patch->>'water_liters', 0, 30),
      water_liters
    ),
    water_goal_liters = coalesce(
      public.analytics_safe_numeric(p_patch->>'water_goal_liters', 0.5, 30),
      water_goal_liters
    ),
    steps = coalesce(
      public.analytics_safe_numeric(p_patch->>'steps', 0, 500000)::integer,
      steps
    ),
    protein_g = coalesce(
      public.analytics_safe_numeric(p_patch->>'protein_g', 0, 2000)::integer,
      protein_g
    ),
    carbs_g = coalesce(
      public.analytics_safe_numeric(p_patch->>'carbs_g', 0, 2000)::integer,
      carbs_g
    ),
    fat_g = coalesce(
      public.analytics_safe_numeric(p_patch->>'fat_g', 0, 2000)::integer,
      fat_g
    ),
    protein_goal_g = coalesce(
      public.analytics_safe_numeric(p_patch->>'protein_goal_g', 0, 2000)::integer,
      protein_goal_g
    ),
    carbs_goal_g = coalesce(
      public.analytics_safe_numeric(p_patch->>'carbs_goal_g', 0, 2000)::integer,
      carbs_goal_g
    ),
    fat_goal_g = coalesce(
      public.analytics_safe_numeric(p_patch->>'fat_goal_g', 0, 2000)::integer,
      fat_goal_g
    ),
    updated_at = now()
  where user_id = p_user_id
    and entry_date = v_date
  returning * into v_row;

  return v_row;
end;
$$;

create or replace function public.increment_analytics_meals(
  p_user_id   uuid,
  p_entry_date date,
  p_calories  integer default 0,
  p_protein   integer default 0,
  p_carbs     integer default 0,
  p_fat       integer default 0
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cal integer := least(greatest(coalesce(p_calories, 0), 0), 20000);
  v_pro integer := least(greatest(coalesce(p_protein, 0), 0), 2000);
  v_car integer := least(greatest(coalesce(p_carbs, 0), 0), 2000);
  v_fat integer := least(greatest(coalesce(p_fat, 0), 0), 2000);
begin
  if p_user_id is null or p_entry_date is null then
    raise exception 'user_id and entry_date are required' using errcode = 'P0001';
  end if;

  if v_cal + v_pro + v_car + v_fat = 0 then
    return;
  end if;

  perform public.analytics_daily_ensure_row(p_user_id, p_entry_date);

  update public.analytics_daily
  set
    calories_consumed = least(20000, coalesce(calories_consumed, 0) + v_cal),
    protein_g         = least(2000, coalesce(protein_g, 0) + v_pro),
    carbs_g           = least(2000, coalesce(carbs_g, 0) + v_car),
    fat_g             = least(2000, coalesce(fat_g, 0) + v_fat),
    updated_at        = now()
  where user_id = p_user_id
    and entry_date = p_entry_date;
end;
$$;

create or replace function public.increment_analytics_workouts(
  p_user_id uuid,
  p_entry_date date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user_id is null or p_entry_date is null then
    raise exception 'user_id and entry_date are required' using errcode = 'P0001';
  end if;

  perform public.analytics_daily_ensure_row(p_user_id, p_entry_date);

  update public.analytics_daily
  set
    workouts_completed = least(30, coalesce(workouts_completed, 0) + 1),
    updated_at = now()
  where user_id = p_user_id
    and entry_date = p_entry_date;
end;
$$;

notify pgrst, 'reload schema';
