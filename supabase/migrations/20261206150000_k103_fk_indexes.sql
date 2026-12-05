-- K-103: three foreign keys had no index, so deleting a user or a plan
-- scanned these tables in full (and RLS lookups by user_id did too).
-- Guarded: production's legacy shape may lack the workout tables.

do $$
begin
  if to_regclass('public.workout_plan_items') is not null then
    execute 'create index if not exists workout_plan_items_user_id_idx on public.workout_plan_items (user_id)';
  end if;
  if to_regclass('public.workout_sessions') is not null then
    execute 'create index if not exists workout_sessions_plan_id_idx on public.workout_sessions (plan_id)';
  end if;
  if to_regclass('public.workout_set_logs') is not null then
    execute 'create index if not exists workout_set_logs_user_id_idx on public.workout_set_logs (user_id)';
  end if;
end $$;
