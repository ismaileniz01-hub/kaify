# Billing (Creem + store policy)

Digital subscriptions use **Creem** as Merchant of Record on the web. Paddle was
removed on 2026-12-05; the `paddle_*` tables stay only as read-only history for
earlier purchases (export, retention and erasure still cover them).

| Surface | Behaviour |
|---------|-----------|
| Website `/pricing` → `/checkout` | Server-created Creem checkout (`POST /api/billing/checkout`), then redirect to Creem |
| Website account | Creem customer portal (`POST /api/billing/portal`) |
| Capacitor iOS/Android | No in-app Checkout — open `https://kaifyai.org/pricing` (or portal URL) in the system browser |

Setup: [creem-setup.md](./creem-setup.md). Policy ADR: [019-store-billing-policy.md](../sustainability/adr/019-store-billing-policy.md)

Webhook handling lives in `lib/services/creem-billing.service.ts` (facade `lib/domains/billing/`); shared tier and event-claim helpers are in `lib/services/billing-core.service.ts`.
