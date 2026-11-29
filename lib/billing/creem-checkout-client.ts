"use client";

import { apiPost } from "@/lib/api/client";
import type { BillingInterval, PlanId } from "@/lib/marketing/pricing-plans";

/**
 * Ask the server for a Creem hosted checkout and send the browser there.
 * The withdrawal acknowledgement is required by the route (z.literal(true)).
 */
export async function startCreemCheckout(input: {
  planId: PlanId;
  interval: BillingInterval;
  discountCode?: string;
}): Promise<void> {
  const code = input.discountCode?.trim();
  const { url } = await apiPost<{ url: string }>("/api/billing/checkout", {
    planId: input.planId,
    interval: input.interval,
    withdrawalConsent: true,
    ...(code ? { discountCode: code } : {}),
  });
  if (!url.startsWith("https://")) throw new Error("invalid_checkout_url");
  window.location.assign(url);
}
