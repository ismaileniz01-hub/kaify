-- K-029: set_index was one session-wide counter capped at 8, so every set
-- after the eighth (e.g. 3 exercises x 3 sets) was written as "set 8". The
-- app now numbers sets per exercise; allow up to 24, the API's per-request cap.

alter table public.workout_set_logs
  drop constraint if exists workout_set_logs_set_index_check;

alter table public.workout_set_logs
  add constraint workout_set_logs_set_index_check
  check (set_index between 1 and 24);
