import type { BillingInterval, PlanId } from "@/lib/marketing/pricing-plans";
import type { SubscriptionTier } from "@/lib/types/database.types";

/**
 * Creem (Merchant of Record) configuration. Server-only values: the API key,
 * the webhook secret and the product IDs never reach the client — checkout is
 * created server-side and the browser is redirected to checkout.creem.io.
 */

export function getCreemApiKey(): string {
  return process.env.CREEM_API_KEY?.trim() ?? "";
}

export function getCreemWebhookSecret(): string {
  return process.env.CREEM_WEBHOOK_SECRET?.trim() ?? "";
}

/** Test keys start with creem_test_; CREEM_ENV=test|live overrides. */
export function getCreemApiBase(): string {
  const explicit = process.env.CREEM_ENV?.trim().toLowerCase();
  const test =
    explicit === "test" ||
    (explicit !== "live" && getCreemApiKey().startsWith("creem_test_"));
  return test ? "https://test-api.creem.io/v1" : "https://api.creem.io/v1";
}

export function isCreemServerConfigured(): boolean {
  return Boolean(getCreemApiKey());
}

const PRODUCT_ENV: Record<PlanId, Record<BillingInterval, string>> = {
  essential: { monthly: "CREEM_PRODUCT_ESSENTIAL", yearly: "CREEM_PRODUCT_ESSENTIAL_YEARLY" },
  pro: { monthly: "CREEM_PRODUCT_PRO", yearly: "CREEM_PRODUCT_PRO_YEARLY" },
  premium: { monthly: "CREEM_PRODUCT_PREMIUM_MAX", yearly: "CREEM_PRODUCT_PREMIUM_MAX_YEARLY" },
};

export const PLAN_TIER: Record<PlanId, SubscriptionTier> = {
  essential: "essential",
  pro: "pro",
  premium: "premium_max",
};

/** Creem product ID for a plan, or undefined when not configured. */
export function getCreemProductId(
  planId: PlanId,
  interval: BillingInterval,
): string | undefined {
  return process.env[PRODUCT_ENV[planId][interval]]?.trim() || undefined;
}

/** The paid 3-day trial ($1.99, one order, never renews), if configured. */
export function getCreemTrialProductId(): string | undefined {
  return process.env.CREEM_PRODUCT_TRIAL?.trim() || undefined;
}

/**
 * The lifetime product. Not sold any more (2026-12-29); the webhook still needs
 * its id to honour and refund orders that were already paid.
 */
export function getCreemOneTimeProductId(): string | undefined {
  return process.env.CREEM_PRODUCT_ONE_TIME?.trim() || undefined;
}

export type CreemProductInfo = {
  tier: SubscriptionTier;
  cycle: "monthly" | "yearly";
};

/** Maps a configured Creem product ID to tier and billing cycle (webhooks). */
export function creemProductInfo(productId: string | undefined): CreemProductInfo | undefined {
  if (!productId) return undefined;
  for (const planId of Object.keys(PRODUCT_ENV) as PlanId[]) {
    for (const interval of ["monthly", "yearly"] as const) {
      if (getCreemProductId(planId, interval) === productId.trim()) {
        return { tier: PLAN_TIER[planId], cycle: interval };
      }
    }
  }
  return undefined;
}
