"use client";

import { apiPost } from "@/lib/api/client";
import {
  CONSENT_TYPES,
  PENDING_LEGAL_CONSENT_KEY,
  PRIVACY_VERSION,
  TERMS_VERSION,
} from "@/lib/legal/constants";
import type { BillingInterval, PlanId } from "@/lib/marketing/pricing-plans";

/**
 * Record the Terms + Privacy acceptance given by the checkout checkbox.
 * The checkout route requires the current policy version; accounts that
 * accepted an older version (or signed in without the clickwrap) would
 * otherwise be refused with 403.
 */
async function recordCheckoutTermsConsent(): Promise<void> {
  await apiPost("/api/consent", {
    consentType: CONSENT_TYPES.TERMS_PRIVACY,
    metadata: {
      termsVersion: TERMS_VERSION,
      privacyVersion: PRIVACY_VERSION,
      acceptedAt: new Date().toISOString(),
      source: "checkout_clickwrap",
    },
  });
  try {
    localStorage.removeItem(PENDING_LEGAL_CONSENT_KEY);
  } catch {
    // Storage unavailable: the pending sync will just record it again.
  }
}

/**
 * Ask the server for a Creem hosted checkout and send the browser there.
 * The checkout checkbox covers Terms + Privacy and the withdrawal notice;
 * both are recorded before the checkout is created.
 */
export async function startCreemCheckout(input: {
  planId: PlanId;
  interval: BillingInterval;
  discountCode?: string;
}): Promise<void> {
  await recordCheckoutTermsConsent();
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

/** The same, for the one-time order offered beside the plans. */
export async function startCreemOneTimeCheckout(): Promise<void> {
  await recordCheckoutTermsConsent();
  const { url } = await apiPost<{ url: string }>("/api/billing/checkout", {
    planId: "one_time",
    withdrawalConsent: true,
  });
  if (!url.startsWith("https://")) throw new Error("invalid_checkout_url");
  window.location.assign(url);
}

/** The paid 7-day trial: one $1.99 card order, once per account. */
export async function startCreemTrialCheckout(): Promise<void> {
  await recordCheckoutTermsConsent();
  const { url } = await apiPost<{ url: string }>("/api/billing/checkout", {
    planId: "trial",
    withdrawalConsent: true,
  });
  if (!url.startsWith("https://")) throw new Error("invalid_checkout_url");
  window.location.assign(url);
}
