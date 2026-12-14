import { describe, it, expect } from "vitest";
import {
  hasActiveSubscription,
  hasLapsedPlan,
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
        new Date(Date.now() - 60_000).toISOString(),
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
      tierExpiresAt: new Date(Date.now() - 60_000).toISOString(),
    };
    expect(hasPaidPlan(expired)).toBe(false);
    expect(resolvePostAuthRedirect(expired, "/chat/kai")).toBe("/pricing");
  });

  it("tells a lapsed member apart from someone who never paid", () => {
    const past = new Date(Date.now() - 86_400_000).toISOString();
    const future = new Date(Date.now() + 86_400_000).toISOString();
    const start = "2026-01-01T00:00:00Z";
    expect(hasLapsedPlan({ tier: "pro", tierStartedAt: start, tierExpiresAt: past })).toBe(true);
    expect(hasLapsedPlan({ tier: "pro", tierStartedAt: start, tierExpiresAt: future })).toBe(false);
    expect(hasLapsedPlan({ tier: "premium_max", tierStartedAt: start, tierExpiresAt: null })).toBe(false);
    expect(hasLapsedPlan({ tier: null, tierStartedAt: null })).toBe(false);
    expect(hasLapsedPlan(null)).toBe(false);
  });
});
