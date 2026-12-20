-- Recompute saved calorie and macro targets with the Dec 20 formula
-- (lib/nutrition/onboarding-recommendation.ts): maintenance now counts planned
-- training (about 4.5 kcal per kg per session, averaged over the week),
-- protein is 2.0 g/kg for recomposition and weight loss, and the muscle-gain
-- surplus follows training age.
--
-- Only users whose latest saved calorie target is within 50 kcal of the OLD
-- formula's output for their current profile and goal are changed; anyone who typed
-- their own calories keeps them. Only each user's latest goals row is
-- updated, the row the app carries forward; past days stay as they were.
-- The owner asked for this on 2026-12-20.

create or replace function pg_temp.kaify_targets(
  p_gender text,
  p_birth_date date,
  p_height_cm numeric,
  p_weight_kg numeric,
  p_activity text,
  p_training_days integer,
  p_goal text,
  p_as_of date,
  p_with_training boolean,
  p_experience text
)
returns table (maintenance integer, target integer, protein integer, carbs integer, fat integer)
language plpgsql
immutable
as $$
declare
  v_age integer := extract(year from age(p_as_of, p_birth_date))::integer;
  v_sex numeric := case p_gender when 'male' then 5 when 'female' then -161 else -78 end;
  v_life numeric := case p_activity
    when 'sedentary' then 1.2
    when 'lightly_active' then 1.28
    when 'moderately_active' then 1.36
    when 'very_active' then 1.44
    when 'athlete' then 1.52
  end;
  v_mult numeric := case p_goal
    when 'lose_weight' then 0.8
    -- Dec 20: the muscle-gain surplus follows training age (unknown keeps 10%).
    when 'build_muscle' then case when not p_with_training then 1.1
      else case p_experience when 'intermediate' then 1.07 when 'advanced' then 1.05 else 1.1 end end
    when 'recomposition' then 0.95
    when 'stay_fit' then 1
    when 'endurance' then 1.05
  end;
  v_bmr numeric;
  v_train numeric;
  v_maint integer;
  v_bmi numeric;
  v_blocked boolean;
  v_target integer;
  v_floor integer;
  v_deficit integer;
  v_per_kg numeric;
  v_protein integer;
  v_fat integer;
begin
  if v_life is null or v_mult is null then
    return;
  end if;
  v_bmr := 10 * p_weight_kg + 6.25 * p_height_cm - 5 * v_age + v_sex;
  v_train := case when p_with_training
    then greatest(0, least(7, coalesce(p_training_days, 0))) * 4.5 * p_weight_kg / 7
    else 0 end;
  v_maint := least(6000, greatest(800, round(v_bmr * v_life + v_train)::integer));
  v_bmi := case when p_height_cm > 0 then p_weight_kg / ((p_height_cm / 100) ^ 2) else 0 end;
  v_blocked := v_mult < 1 and (v_age < 18 or (v_bmi > 0 and v_bmi < 18.5));
  if v_blocked then
    v_target := v_maint;
  elsif p_goal = 'lose_weight' then
    v_deficit := least(600, greatest(350, (round(v_maint * 0.2 / 50) * 50)::integer));
    v_target := v_maint - v_deficit;
  else
    v_target := round(v_maint * v_mult)::integer;
  end if;
  if v_target < v_maint then
    v_floor := greatest(
      case p_gender when 'male' then 1500 when 'female' then 1200 else 1350 end,
      round(v_bmr)::integer
    );
    v_target := greatest(v_target, least(v_floor, v_maint));
  end if;
  v_target := least(6000, greatest(800, v_target));

  v_per_kg := case
    when v_age < 18 then 1.5
    when p_goal in ('recomposition', 'lose_weight') and p_with_training then 2.0
    when p_goal in ('lose_weight', 'build_muscle', 'recomposition') then 1.8
    else 1.4
  end;
  v_protein := least(220, round(p_weight_kg * v_per_kg)::integer, round(v_target * 0.35 / 4)::integer);
  v_fat := greatest(round(p_weight_kg * 0.6)::integer, round(v_target * 0.27 / 9)::integer);
  return query select
    v_maint,
    v_target,
    v_protein,
    greatest(50, round((v_target - v_protein * 4 - v_fat * 9) / 4.0)::integer),
    v_fat;
end;
$$;

do $$
declare
  r record;
  v_old record;
  v_new record;
  v_updated integer := 0;
begin
  for r in
    select distinct on (a.user_id)
      a.user_id, a.entry_date, a.calorie_goal,
      p.gender, p.birth_date, p.height_cm, p.weight_kg, p.activity_level,
      p.training_days_per_week, p.experience_level, s.primary_goal
    from public.analytics_daily a
    join public.profiles p on p.id = a.user_id
    left join public.user_settings s on s.user_id = a.user_id
    where a.calorie_goal is not null
      and a.entry_date <= current_date + 1
      and p.birth_date is not null
      and p.height_cm is not null
      and p.weight_kg is not null
      and p.activity_level is not null
      and p.gender is not null
    order by a.user_id, a.entry_date desc
  loop
    select * into v_old from pg_temp.kaify_targets(
      r.gender::text, r.birth_date, r.height_cm, r.weight_kg, r.activity_level::text,
      r.training_days_per_week, coalesce(r.primary_goal, 'stay_fit'), current_date, false, r.experience_level::text);
    -- Within 50 kcal of the old formula counts as the app's own target (a
    -- birthday or a small weight change since sign-up moves it a little);
    -- anything else is a number the user typed, and stays.
    if not found or abs(v_old.target - r.calorie_goal::numeric) > 50 then
      continue;
    end if;
    select * into v_new from pg_temp.kaify_targets(
      r.gender::text, r.birth_date, r.height_cm, r.weight_kg, r.activity_level::text,
      r.training_days_per_week, coalesce(r.primary_goal, 'stay_fit'), current_date, true, r.experience_level::text);
    update public.analytics_daily
    set maintenance_calorie_goal = v_new.maintenance,
        calorie_goal = v_new.target,
        protein_goal_g = v_new.protein,
        carbs_goal_g = v_new.carbs,
        fat_goal_g = v_new.fat
    where user_id = r.user_id and entry_date = r.entry_date;
    v_updated := v_updated + 1;
  end loop;
  raise notice 'nutrition targets recomputed for % users', v_updated;
end $$;

drop function pg_temp.kaify_targets(text, date, numeric, numeric, text, integer, text, date, boolean, text);
