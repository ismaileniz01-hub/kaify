-- K-006 follow-up: production never ran 20260824200000, so it has no
-- increment_analytics_workouts and 20261204120000 creates it there. A new
-- function is executable by PUBLIC (and Supabase's default privileges add
-- anon / authenticated), so this SECURITY DEFINER function would let any
-- caller add workouts to any user. Same grants as the original migration.

revoke all on function public.increment_analytics_workouts(uuid, date)
  from public, anon, authenticated;
grant execute on function public.increment_analytics_workouts(uuid, date)
  to service_role;
