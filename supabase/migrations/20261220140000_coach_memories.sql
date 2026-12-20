-- Coach memory (long-term). Three parts:
--
-- 1. coach_memories: short dated cards a background job writes after a chat
--    session (goal, dated event, life situation, win, struggle, promise,
--    preference, important moment, month summary). `text` is encrypted by
--    the app (kfe1:). Cards expire by importance (90 days / 6 months /
--    12 months; month summaries 24 months) and are purged after expiry.
--    Safety facts (allergies, injuries...) are NOT here: they live in
--    user_safety_facts and never expire.
-- 2. user_progress_snapshots: one row per user and week, computed from
--    analytics_daily, workout set logs and Leo scans, so a coach can say
--    "two weeks ago you averaged X, now Y" from real numbers.
-- 3. user_coaching_state.memory_extracted_until: how far the extraction job
--    has read the chat.

create table if not exists public.coach_memories (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references public.profiles (id) on delete cascade,
  kind              text not null check (kind in (
                      'goal', 'event', 'life', 'win', 'struggle', 'promise',
                      'preference', 'moment', 'month_summary')),
  text              text not null check (length(text) > 0),
  importance        smallint not null default 1 check (importance between 1 and 3),
  -- 'all' = every coach; otherwise only the named coach sees it.
  visibility        text not null default 'all'
                      check (visibility in ('all', 'alex', 'maya', 'leo', 'kai')),
  learned_by        text check (learned_by in ('alex', 'maya', 'leo', 'kai', 'council')),
  event_date        date,
  followed_up_at    timestamptz,
  source_message_id uuid references public.chat_messages (id) on delete set null,
  expires_at        timestamptz not null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists idx_coach_memories_user
  on public.coach_memories (user_id, expires_at);
create index if not exists idx_coach_memories_expires
  on public.coach_memories (expires_at);
create index if not exists idx_coach_memories_source_message
  on public.coach_memories (source_message_id);

alter table public.coach_memories enable row level security;
drop policy if exists coach_memories_select_own on public.coach_memories;
create policy coach_memories_select_own
  on public.coach_memories
  for select
  to authenticated
  using ((select auth.uid()) = user_id);
revoke all on public.coach_memories from anon;
revoke insert, update, delete on public.coach_memories from authenticated;
grant select on public.coach_memories to authenticated;
grant all on table public.coach_memories to service_role;

create table if not exists public.user_progress_snapshots (
  user_id        uuid not null references public.profiles (id) on delete cascade,
  week_start     date not null,
  days_logged    smallint not null default 0,
  weight_avg_kg  numeric(5, 1),
  calories_avg   integer,
  protein_avg_g  integer,
  workouts       smallint not null default 0,
  steps_avg      integer,
  -- {exercise_key: "load_kg x reps"} for the most trained lifts that week.
  top_lifts      jsonb not null default '{}'::jsonb,
  leo_overall    smallint,
  created_at     timestamptz not null default now(),
  primary key (user_id, week_start)
);

create index if not exists idx_user_progress_snapshots_week
  on public.user_progress_snapshots (week_start);

alter table public.user_progress_snapshots enable row level security;
drop policy if exists user_progress_snapshots_select_own on public.user_progress_snapshots;
create policy user_progress_snapshots_select_own
  on public.user_progress_snapshots
  for select
  to authenticated
  using ((select auth.uid()) = user_id);
revoke all on public.user_progress_snapshots from anon;
revoke insert, update, delete on public.user_progress_snapshots from authenticated;
grant select on public.user_progress_snapshots to authenticated;
grant all on table public.user_progress_snapshots to service_role;

alter table public.user_coaching_state
  add column if not exists memory_extracted_until timestamptz;

notify pgrst, 'reload schema';
