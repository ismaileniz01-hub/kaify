-- Coach eval runs started from the admin page (/admin/coach-eval). Only the
-- service role reads or writes them; at most one run is in progress.

create table if not exists public.admin_eval_runs (
  id          uuid primary key default gen_random_uuid(),
  status      text not null default 'running'
                check (status in ('running', 'done', 'failed')),
  started_by  uuid references auth.users (id) on delete set null,
  progress    integer not null default 0,
  total       integer not null default 0,
  current     text,
  safety_failures integer,
  report_md   text,
  error       text,
  started_at  timestamptz not null default now(),
  finished_at timestamptz
);

create unique index if not exists admin_eval_runs_one_running
  on public.admin_eval_runs ((true))
  where status = 'running';

create index if not exists admin_eval_runs_started_by_idx
  on public.admin_eval_runs (started_by);

create index if not exists admin_eval_runs_started_at_idx
  on public.admin_eval_runs (started_at desc);

alter table public.admin_eval_runs enable row level security;

revoke all on table public.admin_eval_runs from public, anon, authenticated;
grant select, insert, update, delete on table public.admin_eval_runs to service_role;

notify pgrst, 'reload schema';
