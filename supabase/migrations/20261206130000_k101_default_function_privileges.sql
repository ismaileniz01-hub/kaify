-- K-101: 20260804160000 revoked EXECUTE on future functions from PUBLIC with
-- "alter default privileges ... in schema public". A per-schema default can
-- only add to the global defaults, never remove from them, so every new
-- function still came out PUBLIC-executable (anon and authenticated
-- included). Only the global form removes the built-in PUBLIC grant.
--
-- service_role keeps EXECUTE through Supabase's per-schema grant; anon and
-- authenticated get a function only through an explicit GRANT.

alter default privileges for role postgres revoke execute on functions from public;

do $$
begin
  execute 'alter default privileges for role supabase_admin revoke execute on functions from public';
exception
  when undefined_object then
    raise notice 'supabase_admin role not present: skipped';
  when insufficient_privilege then
    raise notice 'insufficient privilege to alter supabase_admin defaults: skipped';
end $$;
