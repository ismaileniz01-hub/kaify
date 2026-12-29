-- The person-by-person leaderboard is gone from the app: no screen used it.
-- Its stored copy (names, photos, streaks of the top 50) was refreshed every
-- 15 minutes; nothing refreshes it any more, so it would stay for good, even
-- after a member deletes their account. Only the country board is kept.
delete from public.leaderboard_snapshots where snapshot_key like 'global:%';
