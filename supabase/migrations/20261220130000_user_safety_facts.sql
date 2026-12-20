-- Safety facts a user tells a coach in chat (allergy, intolerance, injury,
-- health condition, medication, pregnancy, dietary restriction) are a
-- permanent part of the account. They used to live only in coaching_memory,
-- where they were read for 90 days, overwritten by the next fact of the same
-- kind, and deleted with the chat message (on delete cascade) or by the
-- 24-month chat purge.
--
-- This table is not in the retention purge. Rows go away only with the
-- account (on delete cascade from profiles). Deleting the chat message keeps
-- the fact (source_message_id is set to null). `value` is the user's own
-- sentence, encrypted by the app (field-crypto, kfe1:).

create table if not exists public.user_safety_facts (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references public.profiles (id) on delete cascade,
  kind              text not null check (kind in (
                      'allergy', 'intolerance', 'injury', 'condition',
                      'medication', 'pregnancy', 'diet_restriction')),
  value             text not null check (length(value) > 0),
  source            text not null default 'chat' check (source in ('chat', 'backfill')),
  source_message_id uuid references public.chat_messages (id) on delete set null,
  created_at        timestamptz not null default now()
);

create index if not exists idx_user_safety_facts_user
  on public.user_safety_facts (user_id, created_at desc);
create index if not exists idx_user_safety_facts_source_message
  on public.user_safety_facts (source_message_id);

alter table public.user_safety_facts enable row level security;

-- Users can read their own facts (data export, a future profile screen).
-- Writes go through the server (service role) only.
drop policy if exists "user_safety_facts_select_own" on public.user_safety_facts;
create policy "user_safety_facts_select_own"
  on public.user_safety_facts
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.user_safety_facts from anon;
revoke insert, update, delete on public.user_safety_facts from authenticated;
grant select on public.user_safety_facts to authenticated;
grant all on table public.user_safety_facts to service_role;

notify pgrst, 'reload schema';
