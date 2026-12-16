-- Plans now list chat as coach messages a month, not tokens. The column keeps
-- its name, but from this release every coach reply and every team-chat turn
-- counts as one (CHAT_MESSAGE_COST in lib/ai/quota-guard.ts), so its numbers
-- are messages. The weekly share stays a quarter of the month.
--
-- Deploy order: ship the app code first, then apply this migration. Old code
-- reserves 500 per message and would hit these small limits at once.

comment on column public.tier_limits.monthly_text_tokens is
  'Coach messages a month (one per coach reply or team-chat turn). Named for the old token limit.';

insert into public.tier_limits (tier, monthly_text_tokens, maya_photos_daily, leo_photos_weekly)
values
  -- 7-day paid trial: 50 messages in its week (a quarter of 200).
  ('trial',         200, 1, 1),
  ('essential',     300, 2, 1),
  ('pro',           750, 3, 2),
  ('premium_max',  1500, 5, 3)
on conflict (tier) do update set
  monthly_text_tokens = excluded.monthly_text_tokens,
  maya_photos_daily   = excluded.maya_photos_daily,
  leo_photos_weekly   = excluded.leo_photos_weekly;

-- Counters were in tokens. Everyone starts this period at zero messages.
update public.user_usage_counters
set text_tokens_used = 0,
    text_week_used   = 0,
    text_day_used    = 0;

notify pgrst, 'reload schema';
