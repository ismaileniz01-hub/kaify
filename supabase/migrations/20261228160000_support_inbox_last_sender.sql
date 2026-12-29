-- The support inbox puts who is waiting for an answer first, so the list also
-- says who wrote the last message. The return type changes: drop and create.

drop function if exists public.admin_list_support_inbox(integer);

create function public.admin_list_support_inbox(p_limit integer default 100)
returns table (
  id uuid,
  user_id uuid,
  user_name text,
  subject text,
  status text,
  updated_at timestamptz,
  last_message text,
  last_sender text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_service_role();

  return query
  select
    t.id,
    t.user_id,
    coalesce(nullif(trim(p.display_name), ''), 'User'),
    t.subject,
    t.status,
    t.updated_at,
    m.body,
    m.sender
  from public.support_tickets t
  left join public.profiles p on p.id = t.user_id
  join lateral (
    select sm.body, sm.sender
    from public.support_messages sm
    where sm.ticket_id = t.id
    order by sm.created_at desc
    limit 1
  ) m on true
  -- Open conversations are never cut off by the limit in favour of closed ones.
  order by (t.status = 'open') desc, t.updated_at desc
  limit greatest(least(coalesce(p_limit, 100), 200), 1);
end;
$$;

revoke all on function public.admin_list_support_inbox(integer) from public, anon, authenticated;
grant execute on function public.admin_list_support_inbox(integer) to service_role;

notify pgrst, 'reload schema';
