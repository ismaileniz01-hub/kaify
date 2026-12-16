-- The paid 7-day trial ($1.99, one Creem order) gets its own tier with lower
-- limits. A new enum value cannot be used in the transaction that adds it, so
-- it has its own migration; the next one gives it limits.

alter type public.subscription_tier add value if not exists 'trial';
