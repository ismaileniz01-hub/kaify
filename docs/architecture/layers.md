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

**Today (audit K-055):** 66 files and 135 calls across app/ and lib/ still use
the service-role client, many for ordinary reads, so RLS is not a second line
of defence for them. The production read policies were checked on 2026-12-06:
RLS is on for every public table and each user table has an own-row SELECT
policy that `authenticated` can use. Chat and team-chat history, the consent
check and the user's support ticket now read through
`createServerSupabaseClient()` (`tests/services/rls-user-reads.test.ts`).
`tests/architecture/service-role-ratchet.test.ts` stops the count from
growing; lower its ceilings as more reads move.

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
