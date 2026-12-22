-- 1. Thumbs up / down on a coach reply, with one short reason for a "down".
--    Two columns on the message itself: deleting or exporting the message
--    takes the rating with it. Signed-in users have no update right on
--    chat_messages; rate_coach_message() is the only way in and touches
--    nothing but the rating of the caller's own coach replies.
-- 2. user_settings.notify_coach_first: Kai may write first, at most once a
--    week, about a dated event the user told him ("how did the exam go?").
--    The app sends nothing until this column exists.
-- Both parts are additive; no table is rewritten.

alter table public.chat_messages
  add column if not exists feedback smallint,
  add column if not exists feedback_reason text;

alter table public.chat_messages
  drop constraint if exists chat_messages_feedback_check;
alter table public.chat_messages
  add constraint chat_messages_feedback_check check (
    (feedback is null or feedback in (-1, 1))
    and (
      feedback_reason is null
      or (feedback = -1 and feedback_reason in ('robotic', 'missed_point', 'wrong_info', 'too_long'))
    )
  ) not valid;
alter table public.chat_messages
  validate constraint chat_messages_feedback_check;

create index if not exists idx_chat_messages_feedback
  on public.chat_messages (created_at desc)
  where feedback is not null;

revoke update on public.chat_messages from anon, authenticated;

create or replace function public.rate_coach_message(
  p_message_id uuid,
  p_rating smallint,
  p_reason text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = 'P0001';
  end if;

  update public.chat_messages
  set feedback = p_rating,
      feedback_reason = case when p_rating = -1 then p_reason end
  where id = p_message_id
    and user_id = v_user_id
    and sender = 'coach';

  return found;
end;
$$;

revoke all on function public.rate_coach_message(uuid, smallint, text) from public, anon;
grant execute on function public.rate_coach_message(uuid, smallint, text) to authenticated;

alter table public.user_settings
  add column if not exists notify_coach_first boolean not null default true;

comment on column public.chat_messages.feedback is '1 = good reply, -1 = not good (user rating of a coach reply).';
comment on column public.user_settings.notify_coach_first is 'Kai may write first about an event the user told him (at most once a week).';

notify pgrst, 'reload schema';
