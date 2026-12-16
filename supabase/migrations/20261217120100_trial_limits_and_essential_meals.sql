-- Limits for the paid 7-day trial, and a second daily Maya meal scan for
-- Essential. Chat stays a token allowance (monthly_text_tokens), as before;
-- the other plans' token limits do not change and no usage is reset.
--
-- The trial gets 200,000 tokens a month, so 50,000 in a week (the weekly
-- share is a quarter of the month): lower than Essential's 250,000 a week.

insert into public.tier_limits (tier, monthly_text_tokens, maya_photos_daily, leo_photos_weekly)
values ('trial', 200000, 1, 1)
on conflict (tier) do update set
  monthly_text_tokens = excluded.monthly_text_tokens,
  maya_photos_daily   = excluded.maya_photos_daily,
  leo_photos_weekly   = excluded.leo_photos_weekly;

update public.tier_limits
set maya_photos_daily = 2
where tier = 'essential';

notify pgrst, 'reload schema';
