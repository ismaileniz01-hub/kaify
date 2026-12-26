# Disaster Recovery & Backup — Kaify Ai

Last updated: 2026-12-04 (Railway hosting, K-041) · Owner: Engineering / Ops

## Objectives

| Metric | Target |
|--------|--------|
| **RPO** (max data loss) | 24 h (daily Supabase backup + daily manifest) |
| **RTO** (time to restore service) | 4 h (code rollback 15 min + DB restore 1–3 h) |
| **Backup frequency** | Daily automated (Supabase + manifest cron) |
| **Restore drill** | Quarterly |

---

## What is backed up automatically

| Layer | Mechanism | Retention |
|-------|-----------|-----------|
| **Postgres (Supabase)** | Free: encrypted daily dump by [`db-backup.yml`](../../.github/workflows/db-backup.yml) (works on the Free plan). Pro plan only: Supabase daily backups + optional PITR | 30 days (workflow artifacts); Pro: 7 days |
| **Auth users** | Included in Postgres backup and in the daily dump | Same |
| **Storage (avatars)** | Pro backup only; the daily dump holds the database, not the avatar files | Same |
| **DR manifest** | pg_cron `kaify-backup-verification-daily` (01:00 UTC) and `kaify-cleanup-daily` (03:00 UTC), both scheduled by migrations | Rows in `backup_verification_runs` |
| **Application code** | Git `main` + Railway deployment history (service `resilient-flow`, environment `production`) | Indefinite (Git) |
| **Redis (Upstash)** | Cache only — **not source of truth** | Rebuild from DB on loss |
| **Secrets** | Railway service variables + Supabase Vault (`kaify_cron_secret`) — export manually to a password manager | Operator responsibility |

Enable **Point-in-Time Recovery (PITR)** in Supabase dashboard → Project Settings → Database → Backups for RPO &lt; 24 h.

---

## Daily backup verification cron

Schedule: **daily 01:00 UTC** via [`/api/cron/backup-verification`](../../app/api/cron/backup-verification/route.ts) and again at **03:00 UTC** inside [`/api/cron/cleanup`](../../app/api/cron/cleanup/route.ts).

Each run records:
- Row counts for 7 critical tables (`profiles`, `user_streaks`, `gem_ledger`, `chat_messages`, `analytics_daily`, `workout_plans`, `workout_sessions`)
- Latest applied migration version
- Avatar storage object sample count
- Git commit SHA (`RAILWAY_GIT_COMMIT_SHA`)
- **Comparison with the previous run (K-041):** a table that loses more than 20% of its rows, or drops to zero, fails the run (`status = 'error'`, `detail` lists `row_drop:<table>:<before>-><after>`). The failed run shows up in the cost-check cron report and as a Sentry issue (`[alert] …`, tag `alert_type`; also posted to `ALERT_WEBHOOK_URL` when that is set).

Query recent manifests:

```sql
select ran_at, status, migration_count, manifest->'tables' as tables, detail
from public.backup_verification_runs
order by ran_at desc
limit 7;
```

**Alert if:** `status = 'error'`. This is automatic now: the run fails itself on a >20% drop, and the cron dead-man (`cost-check`, every 6 h) reports a failing or missing `backup-verification` heartbeat.

Note: this detects data loss; it does **not** prove a backup can be restored. Only the restore drill below does that.

---

## Restore procedures

### A — Bad deploy (code only, DB intact)

1. Railway dashboard → project → service `resilient-flow` → **Deployments** → last good deployment → **⋮ → Redeploy** (or revert the commit on `main`; Railway deploys `main` after CI)
2. Verify: `curl -A "Mozilla/5.0" https://kaifyai.org/api/health` returns `{"status":"ok"}` with HTTP 200 (503 means the database check failed)
3. Record incident in [`docs/reliability/incident-response.md`](../reliability/incident-response.md)

**RTO:** ~15 minutes

### B — Bad migration (schema/data corruption)

1. **Stop writes:** disable deploys; communicate P1 if user-facing
2. **Do not** edit applied migration files — write forward-fix only if rollback not possible
3. Supabase dashboard → Database → Backups → **Restore** to timestamp before incident  
   OR contact Supabase support for PITR restore
4. Re-apply any migrations that were valid after restore point (careful ordering)
5. Redeploy the known-good Railway deployment whose code matches the restored schema
6. Compare `backup_verification_runs` manifest before/after

**RTO:** 1–4 hours depending on backup size

### C — Full region / project loss

1. Create new Supabase project in same region (eu-central-1)
2. Restore from latest backup export or Supabase support recovery
3. Update Railway service variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
4. Redeploy application
5. Seed the Vault secret `kaify_cron_secret` (same value as Railway `CRON_SECRET`), then apply the migration chain; the pg_cron migrations (20260804171000, 20261204190000) schedule all 8 jobs. Verify with `select jobname, schedule, active from cron.job order by jobname;` (expect 8 rows)
6. Verify Upstash Redis (create new instance if needed; cache cold-start OK)

**RTO:** 4–8 hours

### D — Redis (Upstash) loss

No restore required. Rate limits fail-closed until Upstash restored; cache repopulates from DB on read.

---

## Free encrypted daily backup (any Supabase plan)

Supabase keeps restorable daily backups only on paid plans. Workflow
[`db-backup.yml`](../../.github/workflows/db-backup.yml) runs
[`scripts/ops/db-backup.sh`](../../scripts/ops/db-backup.sh) every day at 00:30 UTC
(and on demand): it dumps roles, schema and data with the Supabase CLI, encrypts the
archive with AES-256 (`gpg --symmetric`) and keeps it as a workflow artifact for 30 days.
The repository may be public, so nothing is stored without the passphrase.

Setup (owner, once): in GitHub → Settings → Environments → `db-drift`, add the secret
`BACKUP_ENCRYPTION_PASSPHRASE` (24+ random characters) and keep the same value in a
password manager. The job fails (and GitHub emails the owner) while it is missing.

Restore from a daily backup:

```bash
# 1. Actions → DB backup → a run → download the artifact, unzip it
gpg --decrypt kaify-db-YYYYMMDDTHHMMSSZ.tar.gz.gpg > backup.tar.gz   # asks for the passphrase
tar -xzf backup.tar.gz   # roles.sql, schema.sql, data.sql
# 2. Into a new Supabase project (Supabase's documented order):
psql "$NEW_DB_URL" --single-transaction -v ON_ERROR_STOP=1 \
  -f roles.sql -f schema.sql \
  -c 'SET session_replication_role = replica' -f data.sql
```

Encrypted columns (chat, coaching memory, injury notes, health conditions) stay
ciphertext in the dump: the app needs the same `DATA_ENCRYPTION_KEY` to read them, so
keep that key in the password manager too.

---

## Manual backup export (operator)

For off-site copy before major migration:

```bash
# Requires Supabase CLI linked to project + database password
supabase db dump --linked -f backup-$(date +%Y%m%d).sql
```

Store encrypted `.sql` in secure object storage (not git).

---

## Quarterly restore drill (automated, free)

Workflow [`restore-drill.yml`](../../.github/workflows/restore-drill.yml) runs
[`scripts/ops/restore-drill.sh`](../../scripts/ops/restore-drill.sh) on a GitHub runner,
quarterly (1 Jan/Apr/Jul/Oct, 04:00 UTC) and on demand (Actions → Restore drill → Run workflow):

1. Dumps production read-only with the Supabase CLI (roles, schema, data — Supabase's documented restore format), using the `db-drift` environment's secrets.
2. Starts a fresh local Supabase stack on the runner with the production Postgres version and **no migrations**, the way a new project starts.
3. Restores roles → schema → data in one transaction (`session_replication_role = replica`), and times it.
4. Checks: each manifest table is present and has no more than 5% fewer rows than the last daily manifest (which is itself in the backup); RLS policies exist; `auth.users` is not empty.
5. Deletes the dump and the stack. The log and job summary show only pass/fail and relative row counts, never data.

It needs no paid branch or second project. Until the `db-drift` environment has its secrets, the production job reports "not configured"; the **rehearsal** job (pull requests that change the drill, or dispatch with `mode = rehearsal`) runs the same restore against a database built from the repository's migrations.

Still manual, after a real restore: log in, check in, chat and export against a restored project, and record the drill below.

### Drill log

| Date | Operator | Scenario | RTO achieved | Notes |
|------|----------|----------|--------------|-------|
| _pending_ | Restore drill workflow | B — production dump restored into a fresh local stack | | Runs once the `db-drift` environment is configured; the rehearsal job proves the procedure on every change |

---

## Related docs

- [`RUNBOOK.md`](../RUNBOOK.md) — operations
- [`RUNBOOK.md`](../RUNBOOK.md)
- [`incident-response.md`](../reliability/incident-response.md)
- Supabase: [Database Backups](https://supabase.com/docs/guides/platform/backups)

Contact: support@kaifyai.org
