# Architecture Layers

## 1. API layer (`app/api/**`)

Every route uses `defineRoute` / `defineDynamicRoute` / `defineCronRoute` from `lib/api/route-handler.ts`.

Guard order: auth → rate limit → CSRF → consent → AI guards → handler.

See [api-inventory.md](../security/api-inventory.md).

## 2. Service layer (`lib/services/**`)

One service per aggregate/use case. Services:

- Never import from `app/**`
- Use `createServerSupabaseClient()` (RLS) for user-scoped reads in new code
- Use `createAdminSupabaseClient()` (service role, skips RLS) only where RLS
  cannot express the rule: RPC mutations, cron jobs, cross-user reads.
  Every query on it must filter by the authenticated `userId`.
- Throw `ApiError` with stable codes

**Today (audit K-055):** 41 of 49 services (67 files and 139 calls across
app/ and lib/) still use the service-role
client for ordinary reads, so RLS is not a second line of defence for them.
Moving them needs the production RLS policies checked first (they drifted
from the migrations, K-139). Until then
`tests/architecture/service-role-ratchet.test.ts` stops the count from
growing; lower its ceilings as services move.

## 3. Domain facades (`lib/domains/**`)

Only two remain: `lib/domains/ai` (chat, photo analysis, team chat) and
`lib/domains/market`. The rest were removed as unused (K-105). Routes import
`lib/services/*` directly; that is fine.

## 4. Data layer (Supabase)

- **RLS** on all user tables
- **Mutations** via SECURITY DEFINER RPCs (`perform_daily_check_in`, `purchase_market_item`, …)
- **Types** generated in `lib/types/database.types.ts`

## 5. Cross-cutting

| Concern | Module |
|---------|--------|
| Cache | `lib/cache`, `lib/cache/keys` |
| Feature flags | `lib/feature-flags` |
| Domain events | `lib/events/*` |
| Observability | Sentry, structured logger |
