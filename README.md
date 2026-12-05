# Kaify Ai

AI fitness coaching app: four coaches (Alex for training, Maya for nutrition,
Leo for physique scans, Kai for motivation) on the web and in a Capacitor
shell for iOS and Android.

Production: **https://kaifyai.org**

## Stack

| Layer | Technology |
|-------|------------|
| Web + API | Next.js 15 (App Router), one Node server on **Railway**, deployed from `main` after CI |
| Database / Auth | Supabase (Postgres, RLS). Sign-in: email code, email + password, Apple, Google; TOTP is optional |
| Scheduled jobs | Supabase `pg_cron` (Railway has no cron) |
| Cache / rate limit | Upstash Redis |
| AI | DeepSeek (chat), Gemini (vision, fallback), with quotas and circuit breakers |
| Billing | Creem (merchant of record) |
| Mobile | Capacitor (iOS / Android) |
| Observability | Sentry, structured logs with request ids |

## Quick start

Node.js 24 (see `.nvmrc`).

```bash
npm ci
cp .env.example .env.local   # every variable the code reads is listed there
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). More detail:
[docs/architecture/developer-onboarding.md](docs/architecture/developer-onboarding.md).

## Checks

| Command | What it runs |
|---------|--------------|
| `npm run ci` | lint, typecheck, i18n check, unit tests with coverage, production build |
| `npm run test` | Vitest (unit, architecture, PGlite database-shape tests) |
| `npm run test:db` | RLS and RPC tests against a local Supabase |
| `npm run test:e2e` | Playwright against a running build |
| `npm run load-test:k6` | k6 smoke test |

CI runs the same gate on every pull request; see `.github/workflows/ci.yml`.

## Documentation

| Topic | Where |
|-------|-------|
| Operations, deploy, rollback, incidents | [docs/RUNBOOK.md](docs/RUNBOOK.md) |
| Backups and restore | [docs/operations/disaster-recovery.md](docs/operations/disaster-recovery.md) |
| Security model | [docs/SECURITY.md](docs/SECURITY.md) |
| Architecture | [docs/architecture/README.md](docs/architecture/README.md) |
| Privacy and compliance | [docs/compliance/README.md](docs/compliance/README.md) |
| Billing (Creem) | [docs/billing/README.md](docs/billing/README.md) |
| Old self-assessments and checklists | [docs/archive/](docs/archive/README.md) (historical, not current) |

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

Contact: support@kaifyai.org · Privacy: privacy@kaifyai.org
