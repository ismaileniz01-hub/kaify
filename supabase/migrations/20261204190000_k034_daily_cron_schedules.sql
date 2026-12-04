-- K-034: the daily/weekly jobs (backup-verification, cleanup, retention-purge)
-- were only in docs/operations/pg-cron-daily-schedules-vault.sql, so a
-- database rebuilt from the migration chain would never run them (Railway does
-- not read vercel.json). Same Vault-guarded pattern as
-- 20260804171000_faz1_pg_cron_vault_schedules.sql: without the
-- 'kaify_cron_secret' Vault secret (clean/local DB) it only raises a notice.
-- Idempotent: existing jobs with these names are replaced.

-- pg_cron and pg_net are created by 20260804171000 (and K-011 for pg_net).

do $$
declare
  j record;
begin
  for j in
    select jobid from cron.job
    where jobname in (
      'kaify-backup-verification-daily',
      'kaify-cleanup-daily',
      'kaify-retention-purge-weekly'
    )
  loop
    perform cron.unschedule(j.jobid);
  end loop;
exception when others then
  raise notice 'unschedule skipped: %', sqlerrm;
end $$;

do $$
declare
  has_secret boolean := false;
begin
  begin
    select exists (
      select 1 from vault.secrets where name = 'kaify_cron_secret'
    ) into has_secret;
  exception when undefined_table then
    has_secret := false;
  when undefined_object then
    has_secret := false;
  when others then
    raise notice 'vault secret probe skipped: %', sqlerrm;
    has_secret := false;
  end;

  if not has_secret then
    raise notice
      'vault secret kaify_cron_secret missing — skipping daily pg_cron HTTP schedules (clean/local DB)';
    return;
  end if;

  perform cron.schedule(
    'kaify-backup-verification-daily',
    '0 1 * * *',
    $job$
    select net.http_get(
      url := 'https://kaifyai.org/api/cron/backup-verification',
      headers := jsonb_build_object(
        'Authorization',
        'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'kaify_cron_secret' limit 1)
      ),
      timeout_milliseconds := 60000
    );
    $job$
  );

  perform cron.schedule(
    'kaify-cleanup-daily',
    '0 3 * * *',
    $job$
    select net.http_get(
      url := 'https://kaifyai.org/api/cron/cleanup',
      headers := jsonb_build_object(
        'Authorization',
        'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'kaify_cron_secret' limit 1)
      ),
      timeout_milliseconds := 60000
    );
    $job$
  );

  perform cron.schedule(
    'kaify-retention-purge-weekly',
    '0 2 * * 0',
    $job$
    select net.http_get(
      url := 'https://kaifyai.org/api/cron/retention-purge',
      headers := jsonb_build_object(
        'Authorization',
        'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'kaify_cron_secret' limit 1)
      ),
      timeout_milliseconds := 60000
    );
    $job$
  );
end $$;
