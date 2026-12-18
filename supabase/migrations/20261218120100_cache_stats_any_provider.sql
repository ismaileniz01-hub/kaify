-- The cache report counted DeepSeek rows only. Any provider that reports cache
-- reads counts now (signature, grants and access check are unchanged).
create or replace function public.admin_get_cache_hit_stats(p_days integer default 7)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_since timestamptz := now() - make_interval(days => greatest(p_days, 1));
  v_hit bigint := 0;
  v_prompt bigint := 0;
  v_calls integer := 0;
begin
  if coalesce(auth.jwt() ->> 'role', '') is distinct from 'service_role'
     and not public.is_admin() then
    raise exception 'Admin only' using errcode = 'P0001';
  end if;

  select
    coalesce(sum((metadata->>'prompt_cache_hit_tokens')::bigint), 0),
    coalesce(sum(prompt_tokens) filter (
      where coalesce((metadata->>'prompt_cache_hit_tokens')::bigint, 0) > 0
    ), 0),
    count(*) filter (
      where coalesce((metadata->>'prompt_cache_hit_tokens')::bigint, 0) > 0
    )
  into v_hit, v_prompt, v_calls
  from public.ai_usage_ledger
  where created_at >= v_since
    and metadata ? 'prompt_cache_hit_tokens';

  return jsonb_build_object(
    'cache_hit_tokens', v_hit,
    'prompt_tokens', v_prompt,
    'cache_ratio_percent', case when v_prompt > 0 then round((v_hit::numeric / v_prompt) * 100) else 0 end,
    'calls_with_cache', v_calls
  );
end;
$$;
