import { describe, expect, it } from "vitest";
import { RENEWAL_GRACE_MS } from "@/lib/billing/entitlement-window";
const PAST_GRACE = Date.now() - RENEWAL_GRACE_MS - 60_000;
import { entitlementIsActive } from "@/lib/billing/entitlement";

describe("entitlementIsActive", () => {
  it("rejects a missing or unpaid snapshot", () => {
    expect(entitlementIsActive(null)).toBe(false);
    expect(entitlementIsActive({ tier: "pro", tierStartedAt: null })).toBe(
      false,
    );
  });

  it("rejects a paid tier past its end date and the renewal grace", () => {
    expect(
      entitlementIsActive({
        tier: "pro",
        tierStartedAt: "2026-01-01T00:00:00.000Z",
        tierExpiresAt: new Date(PAST_GRACE).toISOString(),
      }),
    ).toBe(false);
  });

  it("keeps a renewing plan active just after its end date (renewal grace)", () => {
    expect(
      entitlementIsActive({
        tier: "pro",
        tierStartedAt: "2026-01-01T00:00:00.000Z",
        tierExpiresAt: new Date(Date.now() - 60_000).toISOString(),
      }),
    ).toBe(true);
  });

  it("accepts an in-term paid tier", () => {
    expect(
      entitlementIsActive({
        tier: "pro",
        tierStartedAt: "2026-01-01T00:00:00.000Z",
        tierExpiresAt: new Date(Date.now() + 60_000).toISOString(),
      }),
    ).toBe(true);
  });
});
