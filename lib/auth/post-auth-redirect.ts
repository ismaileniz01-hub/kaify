import type { SubscriptionTier } from "@/lib/types/database.types";
import { sanitizeAuthRedirect } from "@/lib/auth/safe-redirect";
import { entitlementIsActive, planEndIsLive } from "@/lib/billing/entitlement-window";

export function hasActiveSubscription(
  tier: SubscriptionTier | null | undefined,
  tierExpiresAt?: string | null,
): boolean {
  if (tier == null) return false;
  return planEndIsLive(tierExpiresAt);
}

type ProfileLike = {
  tier?: SubscriptionTier | null;
  /** Set only by the billing webhook (`apply_subscription`). Missing = never paid. */
  tierStartedAt?: string | null;
  tierExpiresAt?: string | null;
  /** The last subscription was canceled, not just late with a payment. */
  subscriptionCanceled?: boolean;
};

/** True when billing actually granted a plan — not a leftover default tier. */
export function hasPaidPlan(
  profile: ProfileLike | null | undefined,
): boolean {
  if (!profile) return false;
  if (profile.tierStartedAt === undefined) {
    return hasActiveSubscription(profile.tier, profile.tierExpiresAt);
  }
  return entitlementIsActive(profile);
}

/**
 * The member canceled and the paid time is over. Only they see "subscription
 * ended". A late renewal payment, a refund or a never-paid account is not a
 * cancellation: those members go to pricing.
 */
export function hasCanceledPlan(
  profile: ProfileLike | null | undefined,
): boolean {
  if (!profile?.subscriptionCanceled) return false;
  return !entitlementIsActive(profile);
}

/** Login screen notice after a member who canceled was signed out. */
export const LOGIN_REASON_EXPIRED = "expired";

/** Pricing in renewal mode: sign in first, then pick a plan. */
export const RENEW_PATH = "/pricing?renew=1#renew";

/** Pages where an unpaid member can pay, so sign-in may lead back there. */
export function isPurchasePath(path: string): boolean {
  return /^\/(pricing|checkout)(?=$|[/?#])/.test(path);
}

type PostAuthOptions = {
  /** Store binary: never open website checkout routes. */
  native?: boolean;
};

/**
 * After auth, unpaid web users go to pricing.
 * Native shells never open pricing CTAs — unpaid members stay off product
 * routes (Settings still reachable for account deletion).
 */
export function resolvePostAuthRedirect(
  profile: ProfileLike | null | undefined,
  requested?: string | null,
  options?: PostAuthOptions,
): string {
  const safe = sanitizeAuthRedirect(requested);
  if (safe === "/settings" || safe.startsWith("/settings/")) {
    return safe;
  }
  if (!hasPaidPlan(profile)) {
    if (options?.native) {
      return "/login";
    }
    return isPurchasePath(safe) ? safe : "/pricing";
  }
  return safe;
}

const SUBSCRIPTION_REQUIRED_PREFIXES = [
  "/welcome",
  "/messages",
  "/chat",
  "/analytics",
  "/streak",
  "/trophy-road",
  "/leaderboard",
  "/library",
  "/admin",
  "/myaccount",
] as const;

export function requiresActiveSubscription(pathname: string): boolean {
  return SUBSCRIPTION_REQUIRED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}
