-- Coach chat and photo analysis move to Claude (Anthropic). The usage ledger
-- feeds the daily cost cap, so this must be applied BEFORE the code is deployed.
-- A new enum value cannot be used in the transaction that adds it, hence the
-- separate file for the function change.
alter type public.ai_provider add value if not exists 'anthropic';
