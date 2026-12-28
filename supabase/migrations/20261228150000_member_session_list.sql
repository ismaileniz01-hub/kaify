-- Settings -> Privacy and security: a member can see the devices that are
-- signed in to their own account and sign out one of them.
--
-- Both functions read auth.sessions as the owner but only ever touch rows of
-- auth.uid(). No IP address is returned: the list is for recognising a device,
-- and the address of another device is more than that needs. The app works
-- without these functions (it then offers only "sign out other devices").

create or replace function public.list_my_sessions()
returns table (
  id uuid,
  created_at timestamptz,
  last_seen_at timestamptz,
  user_agent text,
  is_current boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    s.id,
    s.created_at,
    greatest(s.updated_at, s.refreshed_at at time zone 'utc', s.created_at),
    left(s.user_agent, 400),
    s.id::text = coalesce(auth.jwt() ->> 'session_id', '')
  from auth.sessions s
  where s.user_id = auth.uid()
    and (s.not_after is null or s.not_after > now())
  order by 5 desc, 3 desc
  limit 30;
$$;

revoke all on function public.list_my_sessions() from public, anon;
grant execute on function public.list_my_sessions() to authenticated;

-- Deleting the session row also removes its refresh tokens (foreign key), so
-- that device is signed out when its current access token runs out.
create or replace function public.revoke_my_session(p_session_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or p_session_id is null then
    return false;
  end if;

  delete from auth.sessions s
  where s.id = p_session_id
    and s.user_id = auth.uid()
    and s.id::text <> coalesce(auth.jwt() ->> 'session_id', '');

  return found;
end;
$$;

revoke all on function public.revoke_my_session(uuid) from public, anon;
grant execute on function public.revoke_my_session(uuid) to authenticated;

notify pgrst, 'reload schema';
