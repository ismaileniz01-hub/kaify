-- Chat allowance by cost. A call now uses allowance by what it costs
-- (AI_ALLOWANCE_USD_PER_1M_TOKENS, default $0.06 per million), so cache reads
-- use a tenth of fresh input. One allowance token is about one token the coach
-- really reads, and the limits say so: Essential 10M (at most $0.60 of chat a
-- month, inside a $0.70 budget), Pro 25M ($1.50), Premium Max 40M ($2.40, four
-- times Essential), trial 2M ($0.12).
-- Photo limits do not change. Used counts stay as they are: both the old raw
-- tokens and the new allowance tokens are about one read token each.

update public.tier_limits set monthly_text_tokens = 10000000 where tier = 'essential';
update public.tier_limits set monthly_text_tokens = 25000000 where tier = 'pro';
update public.tier_limits set monthly_text_tokens = 40000000 where tier = 'premium_max';
update public.tier_limits set monthly_text_tokens = 2000000  where tier = 'trial';

notify pgrst, 'reload schema';
