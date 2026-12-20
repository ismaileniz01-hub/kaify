# Kaify Ai — Operations Runbook

Operational reference for running Kaify Ai in production. Audience: whoever is on
call. Keep this file up to date when infra changes.

Every environment variable is listed in [`.env.example`](../.env.example); deploy steps are in section 3 below.

## 1. System overview

| Layer            | Technology                              | Notes |
| ---------------- | --------------------------------------- | ----- |
| Web + API        | Next.js 15 (App Router) on **Railway**  | Single deployable; API routes under `app/api/**` |
| Database / Auth  | **Supabase** (Postgres 17, RLS, Auth)   | Project `Kaify Ai` (`urnetodzvszmddzdazdj`), region eu-central-1 |
| Rate limiting / cache | **Upstash Redis** (REST)           | Fail-closed for limits, fail-open for cache |
| Scheduled jobs   | **Supabase pg_cron**                    | Vercel Cron does not run on Railway (see §6) |
| Error tracking   | **Sentry**                              | `@sentry/nextjs`, release = commit SHA |
| Push             | Web Push (VAPID) + **FCM** (native)     | Capacitor app on iOS/Android |
| Auth model       | Email code (OTP), email + password, Apple/Google | Any account with a password can use `/api/auth/password` (also the store-review account); TOTP is optional |

Request flow: `middleware.ts` (IP rate limit, bot/origin checks, CSP nonce,
`x-request-id`) → route handler → service layer (`lib/services/**`) → Supabase
RPC/tables. Every response carries `X-Request-ID` for correlation.

## 2. Environments & access

- **Production**: https://kaifyai.org (Railway service, deployed from `main`).
- **Supabase dashboard**: project `urnetodzvszmddzdazdj`.
- **Staging**: a separate Railway environment plus a separate Supabase project
  (owner setup, see the Phase 2 report). Until it exists, nothing is tested
  against a production-like stack before release.
- **GitHub repository**: must be private, with branch protection on `main`
  (§3) and the `db-production` environment limited to `main` (§5).

Secrets live in Railway service variables, GitHub Actions secrets (DB
workflow only) and `.env.local` (never committed). The full
list of required/optional keys is in `.env.example`.

## 3. Deploy

Production runs on **Railway**, built from `main`. Vercel is not used: its
projects must stay disconnected, and `vercel.json` sets
`git.deploymentEnabled: false` so a re-enabled project cannot deploy a second
production or run duplicate crons.

**Gate (all required, configured once by the owner; see §2):**

1. Work happens on a branch and reaches `main` only through a pull request.
2. Branch protection on `main` requires the CI checks
   `Lint · Typecheck · Test · Build`, `Supabase DB · RLS · RPC` and
   `Supply-chain audit`, plus one approving review; force pushes are blocked.
3. The Railway service has **Wait for CI** enabled, so a commit on `main`
   deploys only after its GitHub checks pass. On pushes those are the fast
   gate (lint, types, tests, build, bundle budget), the database RLS suite and
   the supply-chain audit (about 4 minutes). Lighthouse, Playwright and k6 run
   in the separate `browser` job on pull requests, nightly on `main` and on
   demand; they report problems but never hold a deploy back.
4. `railway.json` makes Railway wait for `GET /api/health` (cheap anonymous
   liveness) before switching traffic, and restarts a crashed process.

Never deploy by hand from a laptop, and never let an agent push or deploy on
its own (the old Cursor auto-push/auto-deploy rules were removed).

Local check before opening a pull request (Node 24, see `.nvmrc`):

```bash
npm ci && npm run lint:strict && npm run typecheck && npm run test:coverage && npm run build
```

Verify after deploy:

```bash
curl -s -A "Mozilla/5.0" https://kaifyai.org/api/health   # expect {"status":"ok",...}
```

### Rollback

Railway keeps every deployment. Railway dashboard → service → **Deployments**
→ the last known-good deployment → **Redeploy** (or **Rollback**). Then revert
the bad commit on `main` through a pull request so the next deploy does not
bring it back.

Code rollback ≠ DB rollback. If a bad migration shipped, write a **forward-fix
migration** (see §5). Never edit an already-applied migration file.

## 4. Environment variables

Critical (app will not function without these — validated at boot by
`lib/startup/validate-env.ts`):

- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`

Important (degraded behaviour if missing):

- `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` — **rate limiting fails
  closed in production if absent** (requests get 429/500). Health check reports
  `down`.
- `CRON_SECRET` — gates `/api/cron/*` and the detailed `/api/health` output.
  Must have **no leading/trailing whitespace** (the platform rejects it otherwise).
- `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` — error tracking.
- `SENDER_API_KEY` — waitlist/subscribe (Sender.net).
- `VAPID_*`, Firebase (`FCM`) creds — push notifications.

After changing a Railway variable, **redeploy** the service for it to take effect.

### Email OTP (6-digit code, not magic link)

Signup/login goes through `lib/auth/send-otp-server.ts`. New or unverified
addresses receive the **Confirm signup** template, verified ones **Magic Link**.
Both must use `{{ .Token }}` and contain no link.

**Security:** the server never confirms an address; only a code from the mailbox
(or Apple/Google) does. Keep "Confirm email" ON. Turning it off, or putting
`{{ .ConfirmationURL }}` in **Confirm signup**, re-opens account pre-takeover.
Check with `node scripts/ops/preflight-auth-config.mjs` (read-only).

**One-time setup (production):**

1. Supabase → **Authentication → Email Templates**
2. **Magic Link** — paste `supabase/email-templates/magic-link-otp.en.html`
3. **Confirm signup** — paste `supabase/email-templates/confirm-signup-otp.en.html` (zorunlu: yeni kullanıcılar bu şablonu alır)
4. **Change Email Address** — paste `supabase/email-templates/email-change-otp.en.html`
5. Üç şablonda da **`{{ .Token }}` olmalı**, hiçbir bağlantı (`{{ .ConfirmationURL }}`, `href`) **olmamalı**. Kısayol: `npm run auth:otp-template`
6. **Authentication → Providers → Email → Email OTP length → 6**

Or apply via Management API (needs personal access token):

```bash
SUPABASE_ACCESS_TOKEN=... npm run auth:otp-template
```

Dashboard: https://supabase.com/dashboard/project/urnetodzvszmddzdazdj/auth/templates

## 5. Database & migrations

- Migrations live in `supabase/migrations/*.sql`, timestamp-prefixed, applied in
  order. They are **append-only** — never rewrite an applied file.
- **Write migrations expand-first**: a migration must keep the currently
  deployed code working (add columns/functions before code uses them; drop or
  rename only after no deployed code needs the old shape).
- **Order:** merge the pull request → run the **DB migrations** workflow with
  `apply: true` (GitHub → Actions; it runs in the `db-production`
  environment, does a dry run, then `supabase db push`) → then let Railway
  deploy the code. Do not apply DDL by hand or through an MCP tool.
- **Drift:** the same workflow compares production with the repository daily
  (and on demand): production migrations missing from the repository, pending
  migrations and any `supabase db diff` line that is not in
  `supabase/drift-baseline.sql` fail it. Production predates the migration
  chain and keeps a known legacy shape (see `tests/db-shape`); that file lists
  those known differences. Trim it when production stops differing; never add
  a line without knowing why production differs. It deliberately has no
  pull-request trigger, because a pull request runs its own copy of the file.
- **Secrets** live in two GitHub *environments*, both limited to the `main`
  branch: `db-drift` and `db-production` (add required reviewers to
  `db-production` once the GitHub plan allows it; not available on Free for
  private repositories).
  Each needs the secrets `SUPABASE_ACCESS_TOKEN` and `SUPABASE_DB_PASSWORD`
  and the variable `SUPABASE_PROJECT_REF`; without them drift reports "not
  configured". `scripts/ops/check-migration-history.sh` parses the CLI table
  and fails closed if it cannot read a single version.
- Every CI run rebuilds the schema from the migrations twice (DB job) and the
  unit suite checks migration-only and legacy schema shapes (`tests/db-shape`).
- After **any** schema change, run the advisors and fix new findings:
  - Security advisor and Performance advisor (Supabase dashboard → Advisors, or
    MCP `get_advisors`).
- Key invariants enforced in-DB (do not bypass with the service role casually):
  - RLS is default-deny; user-scoped reads use the anon+JWT (authenticated)
    client so RLS applies. Service-role is only for server-authoritative writes.
  - Money/streak logic is in `SECURITY DEFINER` RPCs scoped by `auth.uid()`
    (`perform_daily_check_in`, `earn_gems`, `spend_gems`,
    `check_and_increment_usage`, `process_referral`). These are intentionally
    callable by `authenticated` — the advisor warning is expected.

## 6. Scheduled jobs

All times **UTC**.

**Railway does not run `vercel.json` crons**, so the "Vercel (backup)" column below is not active in production (audit DB-14, a later phase); the schedules stay in `vercel.json` only as a record. Production freshness (ADR 009) uses **Supabase pg_cron + pg_net** with Vault secret `kaify_cron_secret`: apply [`docs/operations/pg-cron-frequent-schedules-vault.sql`](./operations/pg-cron-frequent-schedules-vault.sql) (or migration `20260804171000_faz1_pg_cron_vault_schedules.sql`). Seed secret once via `node scripts/ops/apply-pg-cron.mjs --seed-vault` if missing.

| Job | Vercel (backup) | pg_cron (production) | Path | Notes |
|-----|-----------------|----------------------|------|-------|
| Retention purge | Sun 02:00 | Weekly | `/api/cron/retention-purge` | GDPR automated purge |
| **Cleanup + backup manifest** | Daily 03:00 | Daily | `/api/cron/cleanup` | Idempotency prune + **DR row-count snapshot** |
| Cost check | Daily 04:00 | Every 6h | `/api/cron/cost-check` | AI spend anomaly |
| Self-recovery | Daily 05:00 | Every 15m | `/api/cron/self-recovery` | DB probe, clear degraded mode |
| Notifications | Daily 06:00 | Hourly (+ legacy 2h) | `/api/cron/notifications` | Timezone-aware fan-out |
| Outbox | Daily 07:00 | Hourly | `/api/cron/outbox` | Domain event processor (handlers + mark) |
| Leaderboard snapshot | Daily 08:00 | Every 15m | `/api/cron/leaderboard-snapshot` | DB snapshot + Redis warm (~14m TTL) |

Manual backup manifest: `GET /api/cron/backup-verification` with `CRON_SECRET`.

**Disaster recovery:** see [`docs/operations/disaster-recovery.md`](./operations/disaster-recovery.md).

- **Notifications (pg_cron)** — Supabase `pg_cron`, every 2h, calls
  `GET /api/cron/notifications` with `Authorization: Bearer $CRON_SECRET` via
  `pg_net` (30s timeout). Timezone-aware, paginates profiles in pages of 1000,
  dedup keys make re-runs idempotent.

Check pg_cron status in Supabase SQL editor:

```sql
select jobid, schedule, active, jobname from cron.job;
select * from cron.job_run_details order by start_time desc limit 20;
```

If notifications stop: verify the job is `active`, `CRON_SECRET` matches, and
`job_run_details` has no HTTP errors/timeouts.

## 7. Observability

- **Logs**: structured single-line JSON (`lib/logger.ts`) in Railway logs. Filter
  by `requestId` to trace one request end-to-end (matches the `X-Request-ID`
  response header). Sensitive keys are auto-redacted.
- **Errors**: server 5xx and unexpected throws are sent to Sentry from
  `handleApiError` (4xx client errors are not, by design). Events are tagged
  with `error_code` and the deploy `release`. Workout plan writes use
  `INTERNAL_ERROR` on missing tables so operators can tell SQL is not applied.
- **Health**: `GET /api/health` — coarse `{status,timestamp}` for anonymous
  callers (200 healthy / 503 critical). Full dependency detail requires
  `Authorization: Bearer $CRON_SECRET`.
- **Operator hub**: `/admin` — users, today's AI cost, degraded mode, env flags.
  Sub-pages: `/admin/costs` (token/USD ledger), `/admin/self-heal`,
  `/admin/audit` (admin action trail).
- **AI cost ledger**: every Claude/Gemini call writes to `ai_usage_ledger`
  (estimated USD from `AI_COST_*` env rates). Anomalies land in `cost_alerts`.
  Tune thresholds: `AI_COST_USER_DAILY_TOKENS_ALERT`,
  `AI_COST_DAILY_ANOMALY_MULTIPLIER`.

## 8. Incident response

Severity taxonomy + on-call checklist: [`docs/reliability/incident-response.md`](./reliability/incident-response.md)
(`lib/reliability/incident-severity.ts`).

1. **Triage**: `curl -A "Mozilla/5.0" https://kaifyai.org/api/health`. If 503,
   the detail (with `CRON_SECRET`) shows which dependency is down.
2. **Check Sentry** for the error spike; grab a `request_id`.
3. **Check Railway logs** filtered by that `request_id`.
4. **Mitigate**:
   - Bad deploy → rollback (§3).
   - Bad migration → forward-fix migration (§5).
   - Dependency down → see §9.

## 9. Common failures & fixes

| Symptom | Likely cause | Fix |
| ------- | ------------ | --- |
| All API returns 429/500, health `rateLimiter: down` | Upstash down or env missing | Restore `UPSTASH_*`; confirm Upstash service; limiter is fail-closed in prod by design |
| `/api/cron/*` returns 401 | `CRON_SECRET` mismatch/whitespace | Reset secret in Railway + pg_cron header; redeploy |
| Notifications not sent | pg_cron inactive / pg_net timeout | See §6; re-schedule with higher `timeout_milliseconds` |
| Health `database: down` | Supabase outage / bad service key | Check Supabase status; verify `SUPABASE_SERVICE_ROLE_KEY` |
| AI chat failing, health `ai: degraded/down` | Provider outage → circuit breaker open | Wait for breaker half-open; check provider status/keys. High-risk safety replies still return without a model call. |
| Library plan apply fails | Phase 3 SQL not applied | Apply `supabase/migrations/20260826150000_phase3_workout_plans.sql`. Daily workout increment still works. |
| Waitlist signups failing | `SENDER_API_KEY` missing/invalid | Set key in Railway; retry |
| Build fails in CI on env | Missing build-safe placeholder | Placeholders are set in `.github/workflows/ci.yml` |

## 10. Local development

```bash
npm ci
cp .env.example .env.local   # fill in secrets
npm run dev
```

Before pushing: `npm run ci` must pass. New logic needs unit tests; the coverage
gate is enforced in `vitest.config.ts`.

## 11. Disaster recovery & backups

Full procedures: [`docs/operations/disaster-recovery.md`](./operations/disaster-recovery.md)

- **Daily manifest:** `/api/cron/cleanup` (03:00 UTC) writes row-count snapshot to `backup_verification_runs`.
- **Supabase backups:** enable daily backups + PITR in Supabase dashboard (Database → Backups).
- **Code rollback:** Railway → redeploy the last known-good deployment (§3). There is no runtime switch back to an older chat pipeline (K-052).
- **DB restore:** Supabase dashboard → restore to point-in-time; then redeploy matching commit.
- **Quarterly drill:** restore staging clone and document RTO in DR runbook.
