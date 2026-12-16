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

describe("paid trial window", () => {
  const now = Date.parse("2026-12-20T12:00:00Z");
  it("ends the trial exactly at its end date, with no renewal grace", () => {
    const end = "2026-12-20T11:00:00Z";
    expect(entitlementIsActive({ tier: "trial", tierStartedAt: "2026-12-13T11:00:00Z", tierExpiresAt: end }, now)).toBe(false);
    expect(entitlementIsActive({ tier: "essential", tierStartedAt: "2026-11-20T11:00:00Z", tierExpiresAt: end }, now)).toBe(true);
  });
  it("keeps a trial active before its end date", () => {
    expect(
      entitlementIsActive({ tier: "trial", tierStartedAt: "2026-12-14T00:00:00Z", tierExpiresAt: "2026-12-21T00:00:00Z" }, now),
    ).toBe(true);
  });
});
