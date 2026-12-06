-- K-103: three foreign keys had no index, so deleting a user or a plan
-- scanned these tables in full (and RLS lookups by user_id did too).
-- Guarded: production's legacy shape may lack the workout tables or columns.

do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'workout_plan_items' and column_name = 'user_id') then
    execute 'create index if not exists workout_plan_items_user_id_idx on public.workout_plan_items (user_id)';
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'workout_sessions' and column_name = 'plan_id') then
    execute 'create index if not exists workout_sessions_plan_id_idx on public.workout_sessions (plan_id)';
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'workout_set_logs' and column_name = 'user_id') then
    execute 'create index if not exists workout_set_logs_user_id_idx on public.workout_set_logs (user_id)';
  end if;
end $$;
