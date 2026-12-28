-- Admin panel -> Users: find an account by name, e-mail, invite code or id.
-- E-mail lives in auth.users, which only the owner of this function can read.

create or replace function public.admin_search_users(p_query text, p_limit integer default 30)
returns table (id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_query text := left(trim(coalesce(p_query, '')), 120);
  -- % _ \ are typed as themselves, not as wildcards.
  v_like text := '%' || replace(replace(replace(v_query, '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  perform public.require_service_role();
  if length(v_query) < 2 then
    return;
  end if;

  return query
  select p.id
  from public.profiles p
  left join auth.users u on u.id = p.id
  where p.display_name ilike v_like
     or u.email ilike v_like
     or lower(p.referral_code) = lower(v_query)
     or p.id::text = lower(v_query)
  order by p.created_at desc
  limit greatest(least(coalesce(p_limit, 30), 50), 1);
end;
$$;

revoke all on function public.admin_search_users(text, integer) from public, anon, authenticated;
grant execute on function public.admin_search_users(text, integer) to service_role;

notify pgrst, 'reload schema';
