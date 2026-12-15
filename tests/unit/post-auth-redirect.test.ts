import { describe, it, expect } from "vitest";
import { RENEWAL_GRACE_MS } from "@/lib/billing/entitlement-window";
const PAST_GRACE = Date.now() - RENEWAL_GRACE_MS - 60_000;
import {
  hasActiveSubscription,
  hasCanceledPlan,
  RENEW_PATH,
  hasPaidPlan,
  requiresActiveSubscription,
  resolvePostAuthRedirect,
} from "@/lib/auth/post-auth-redirect";

describe("post-auth-redirect", () => {
  it("sends users without a plan to pricing on web", () => {
    expect(resolvePostAuthRedirect({ tier: null })).toBe("/pricing");
    expect(resolvePostAuthRedirect({ tier: null }, "/welcome")).toBe("/pricing");
  });

  it("keeps unpaid native users off product routes (no pricing CTA)", () => {
    expect(
      resolvePostAuthRedirect({ tier: null }, "/welcome", { native: true }),
    ).toBe("/login");
    expect(
      resolvePostAuthRedirect({ tier: null }, "/myaccount", { native: true }),
    ).toBe("/login");
  });

  it("lets unpaid users reach Settings to delete their account", () => {
    expect(resolvePostAuthRedirect({ tier: null }, "/settings")).toBe("/settings");
    expect(resolvePostAuthRedirect({ tier: null }, "/settings/security")).toBe(
      "/settings/security",
    );
  });

  it("honours requested path when subscribed", () => {
    expect(resolvePostAuthRedirect({ tier: "pro" }, "/welcome")).toBe("/welcome");
  });

  it("does not treat a leftover unpaid tier as access to /welcome", () => {
    expect(
      resolvePostAuthRedirect(
        { tier: "essential", tierStartedAt: null },
        "/welcome",
      ),
    ).toBe("/pricing");
    expect(hasPaidPlan({ tier: "essential", tierStartedAt: null })).toBe(false);
    expect(
      hasPaidPlan({ tier: "pro", tierStartedAt: "2026-08-23T00:00:00.000Z" }),
    ).toBe(true);
  });

  it("detects subscription-gated routes", () => {
    expect(requiresActiveSubscription("/welcome")).toBe(true);
    expect(requiresActiveSubscription("/messages/123")).toBe(true);
    expect(requiresActiveSubscription("/myaccount")).toBe(true);
    expect(requiresActiveSubscription("/pricing")).toBe(false);
  });

  it("checks active subscription", () => {
    expect(hasActiveSubscription(null)).toBe(false);
    expect(hasActiveSubscription("essential")).toBe(true);
    expect(
      hasActiveSubscription(
        "essential",
        new Date(PAST_GRACE).toISOString(),
      ),
    ).toBe(false);
    expect(
      hasActiveSubscription(
        "essential",
        new Date(Date.now() + 60_000).toISOString(),
      ),
    ).toBe(true);
  });

  it("rejects a paid-looking profile after its entitlement expires", () => {
    const expired = {
      tier: "pro" as const,
      tierStartedAt: "2026-01-01T00:00:00.000Z",
      tierExpiresAt: new Date(PAST_GRACE).toISOString(),
    };
    expect(hasPaidPlan(expired)).toBe(false);
    expect(resolvePostAuthRedirect(expired, "/chat/kai")).toBe("/pricing");
  });

  it("shows the ended notice only to members who canceled", () => {
    const start = "2026-01-01T00:00:00Z";
    const revoked = { tier: null, tierStartedAt: start, tierExpiresAt: null };
    expect(hasCanceledPlan({ ...revoked, subscriptionCanceled: true })).toBe(true);
    // Late renewal payment, refund: the plan stopped, but nobody canceled.
    expect(hasCanceledPlan({ ...revoked, subscriptionCanceled: false })).toBe(false);
    expect(hasCanceledPlan(revoked)).toBe(false);
    expect(
      hasCanceledPlan({ tier: "pro", tierStartedAt: start, tierExpiresAt: new Date(PAST_GRACE).toISOString() }),
    ).toBe(false);
    // Canceled once, subscribed again.
    expect(hasCanceledPlan({ tier: "pro", tierStartedAt: start, subscriptionCanceled: true })).toBe(false);
    expect(hasCanceledPlan({ tier: null, tierStartedAt: null })).toBe(false);
    expect(hasCanceledPlan(null)).toBe(false);
  });

  it("brings a renewing member back to the purchase page after sign-in", () => {
    const unpaid = { tier: null, tierStartedAt: "2026-01-01T00:00:00Z" };
    expect(resolvePostAuthRedirect(unpaid, RENEW_PATH)).toBe(RENEW_PATH);
    expect(resolvePostAuthRedirect(unpaid, "/checkout?plan=pro&interval=yearly")).toBe("/checkout?plan=pro&interval=yearly");
    expect(resolvePostAuthRedirect(unpaid, "/checkout-x")).toBe("/pricing");
    expect(resolvePostAuthRedirect(unpaid, "/pricing", { native: true })).toBe("/login");
  });
});
