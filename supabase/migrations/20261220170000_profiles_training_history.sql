-- Sign-up asks how long the user has been training (not a self-rated
-- "beginner / intermediate / advanced" label). Coaches turn it into concrete
-- volume, effort and progression rules (lib/coaching/training-prescription.ts).
-- Nullable: existing users keep their experience_level and can answer it
-- later on their account page. The owner writes it like any other profile
-- field (protect_profile_columns does not guard it).

alter table public.profiles
  add column if not exists training_history text;

alter table public.profiles
  drop constraint if exists profiles_training_history_check;

alter table public.profiles
  add constraint profiles_training_history_check
  check (
    training_history is null
    or training_history in ('none', 'under_1y', '1_3y', '3_5y', 'over_5y')
  );

comment on column public.profiles.training_history is
  'How long the user has trained: none, under_1y, 1_3y, 3_5y, over_5y (sign-up answer).';

notify pgrst, 'reload schema';
