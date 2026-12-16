import type { SubscriptionTier } from "@/lib/types/database.types";

/* Pure plan-window checks, shared by the server, the web app and the store app. */

export type EntitlementSnapshot = {
  tier?: SubscriptionTier | null;
  tierStartedAt?: string | null;
  tierExpiresAt?: string | null;
};

/**
 * Plans renew automatically. The renewal charge and its webhook can land a
 * little after the period end (and Creem retries a failed card for a while),
 * so a renewing member keeps access for this long past the stored end date.
 * A plan that is really over is revoked by its canceled/expired webhook.
 */
export const RENEWAL_GRACE_MS = 48 * 60 * 60 * 1000;

/**
 * No end date (lifetime) or an end date still inside the renewal grace. The
 * paid trial never renews, so it ends exactly at its end date.
 */
export function planEndIsLive(
  tierExpiresAt: string | null | undefined,
  nowMs: number = Date.now(),
  tier?: SubscriptionTier | null,
): boolean {
  if (!tierExpiresAt) return true;
  const expiresAt = Date.parse(tierExpiresAt);
  const grace = tier === "trial" ? 0 : RENEWAL_GRACE_MS;
  return Number.isFinite(expiresAt) && expiresAt + grace > nowMs;
}

export function entitlementIsActive(
  entitlement: EntitlementSnapshot | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!entitlement?.tier || !entitlement.tierStartedAt) return false;
  return planEndIsLive(entitlement.tierExpiresAt, nowMs, entitlement.tier);
}
