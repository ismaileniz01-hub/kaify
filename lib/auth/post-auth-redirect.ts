import type { SubscriptionTier } from "@/lib/types/database.types";
import { sanitizeAuthRedirect } from "@/lib/auth/safe-redirect";
import { entitlementIsActive, planEndIsLive } from "@/lib/billing/entitlement-window";

export function hasActiveSubscription(
  tier: SubscriptionTier | null | undefined,
  tierExpiresAt?: string | null,
): boolean {
  if (tier == null) return false;
  return planEndIsLive(tierExpiresAt, Date.now(), tier);
}

type ProfileLike = {
  tier?: SubscriptionTier | null;
  /** Set only by the billing webhook (`apply_subscription`). Missing = never paid. */
  tierStartedAt?: string | null;
  tierExpiresAt?: string | null;
  /** The last subscription was canceled, not just late with a payment. */
  subscriptionCanceled?: boolean;
  /** The plan stopped because a renewal payment failed. */
  paymentIssue?: boolean;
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
 * A member on a full plan, not the paid 3-day trial. Pricing and checkout
 * still sell plans to a trial member, so they use this instead of hasPaidPlan.
 */
export function hasFullPlan(profile: ProfileLike | null | undefined): boolean {
  return hasPaidPlan(profile) && profile?.tier !== "trial";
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

/** Plan, usage, payments. Open to members whose plan has stopped. */
export const MEMBERSHIP_PATH = "/membership";

export const CHECKOUT_DONE_PATH = "/checkout/done";

/**
 * Where Creem sends the buyer after paying. The page waits for exactly this
 * plan: a trial member who buys a full plan already has a live one.
 */
export function checkoutDonePath(tier: SubscriptionTier): string {
  return `${CHECKOUT_DONE_PATH}?plan=${tier}`;
}

/** Pages where an unpaid member can pay, so sign-in may lead back there. */
export function isPurchasePath(path: string): boolean {
  return /^\/(pricing|checkout|membership)(?=$|[/?#])/.test(path);
}

/**
 * Where a signed-in member without a live plan goes on the web. After a failed
 * payment that is the membership page (update the card), not pricing: a second
 * subscription there could be charged twice.
 */
export function unpaidHome(profile: ProfileLike | null | undefined): string {
  return profile?.paymentIssue ? MEMBERSHIP_PATH : "/pricing";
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
    return isPurchasePath(safe) ? safe : unpaidHome(profile);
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
