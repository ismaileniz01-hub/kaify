# Creem billing — setup and cut-over

Kaify Ai sells through Creem (Merchant of Record), the only billing provider
(Paddle was removed on 2026-12-05). `CREEM_API_KEY` and `CREEM_WEBHOOK_SECRET`
are required in production; boot fails without them.

## How it works

- **Checkout:** `POST /api/billing/checkout` (signed-in user, Terms consent,
  withdrawal acknowledgement) creates a Creem checkout server-side and returns
  `checkout_url`. Metadata: `user_id`, `plan`, `interval`, `withdrawal_waiver_at`.
  Creem returns the buyer to `/checkout/done?plan=<tier>`, which waits until the webhook has switched the plan on.
- **Webhook:** `POST /api/webhooks/creem`, verified with the `creem-signature`
  header (hex HMAC-SHA256 of the raw body). Events are claimed once in
  `billing_events`; failures return 503 so Creem retries with the same id.
- **Access:** `active` and `scheduled_cancel` grant the plan until
  `current_period_end_date`; `canceled`, `expired`, `unpaid`, a full refund
  and a dispute revoke it. `past_due` and `paused` only update the mirror.
- **Portal / account deletion:** Creem customers get the Creem customer
  portal; deleting an account cancels live Creem subscriptions immediately.
- **Tables:** `creem_customers`, `creem_subscriptions` (service-role writes,
  users read their own rows).

## Owner checklist

1. Creem dashboard → Products: create six recurring products (Essential, Pro,
   Premium Max × monthly / yearly) with the prices shown on /pricing.
2. Creem → Developers → Webhooks: add `https://kaifyai.org/api/webhooks/creem`
   and copy the signing secret.
3. Supabase SQL editor: run `supabase/migrations/20261127120000_creem_billing.sql`.
4. Railway → kaify → Variables (never paste these in chat or commit them):
   `CREEM_API_KEY`, `CREEM_WEBHOOK_SECRET`,
   `CREEM_PRODUCT_ESSENTIAL`, `CREEM_PRODUCT_ESSENTIAL_YEARLY`,
   `CREEM_PRODUCT_PRO`, `CREEM_PRODUCT_PRO_YEARLY`,
   `CREEM_PRODUCT_PREMIUM_MAX`, `CREEM_PRODUCT_PREMIUM_MAX_YEARLY`,
   then `NEXT_PUBLIC_BILLING_PROVIDER=creem` (public; needs a rebuild).
5. Test first with a `creem_test_...` key and test product IDs: card
   `4111 1111 1111 1111`, check that the plan activates and that Manage
   billing opens the Creem portal. Then switch to live keys and products.

Production refuses to start when `NEXT_PUBLIC_BILLING_PROVIDER=creem` is set
without `CREEM_API_KEY` and `CREEM_WEBHOOK_SECRET`.

## Pricing update (December 2026): paid trial and 20% yearly discount

New live products were created next to the old ones. Product ids are not
secrets, so they are listed here; set them in Railway when this change is
deployed (deploy the code first, then run the migrations).

| Railway variable | Creem product | Price | Product id |
| --- | --- | --- | --- |
| `CREEM_PRODUCT_TRIAL` | Kaify Ai 3-day trial | $1.99 one-time | `prod_2cL9mnxDQZRY9ZtxSMegY8` |
| `CREEM_PRODUCT_ESSENTIAL_YEARLY` | Kaify Ai Essential (Yearly, 20% off) | $143.90 / year | `prod_7VNVrW9GS1JZVdqAV3Nten` |
| `CREEM_PRODUCT_PRO_YEARLY` | Kaify Ai Pro (Yearly, 20% off) | $239.90 / year | `prod_4xqyEIcFmP9iDQbke0goS3` |
| `CREEM_PRODUCT_PREMIUM_MAX_YEARLY` | Kaify Ai Premium (Yearly, 20% off) | $335.90 / year | `prod_6cm8c8AcwC9fjwWGQPqOVx` |

The monthly products are unchanged. The lifetime product is no longer sold
(2026-12-29): archive it in Creem, but keep `CREEM_PRODUCT_ONE_TIME` set so
earlier orders keep their access and can be refunded. Once the new
ids are live, the old yearly products (12 months for the price of 11) can be
archived in Creem.
