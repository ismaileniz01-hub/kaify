/**
 * The checkout route refuses accounts without Terms + Privacy consent for the
 * current policy version (403). The checkout checkbox covers that consent, so
 * the client records it before asking for a checkout.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const apiPost = vi.fn();
vi.mock("@/lib/api/client", () => ({ apiPost: (...args: unknown[]) => apiPost(...args) }));

import { startCreemCheckout, startCreemOneTimeCheckout } from "@/lib/billing/creem-checkout-client";
import { CONSENT_TYPES, PRIVACY_VERSION, TERMS_VERSION } from "@/lib/legal/constants";

describe("startCreemCheckout", () => {
  const assign = vi.fn();

  beforeEach(() => {
    apiPost.mockReset();
    assign.mockReset();
    vi.stubGlobal("window", { location: { assign } });
    vi.stubGlobal("localStorage", { removeItem: vi.fn() });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("records the current Terms + Privacy consent before creating the checkout", async () => {
    apiPost.mockImplementation(async (path: string) =>
      path === "/api/billing/checkout" ? { url: "https://checkout.creem.io/x" } : { recorded: true },
    );

    await startCreemCheckout({ planId: "pro", interval: "monthly" });

    expect(apiPost.mock.calls.map((c) => c[0])).toEqual(["/api/consent", "/api/billing/checkout"]);
    expect(apiPost.mock.calls[0][1]).toMatchObject({
      consentType: CONSENT_TYPES.TERMS_PRIVACY,
      metadata: { termsVersion: TERMS_VERSION, privacyVersion: PRIVACY_VERSION, source: "checkout_clickwrap" },
    });
    expect(assign).toHaveBeenCalledWith("https://checkout.creem.io/x");
  });

  it("does not create a checkout when the consent cannot be recorded", async () => {
    apiPost.mockRejectedValueOnce(new Error("network"));

    await expect(startCreemCheckout({ planId: "pro", interval: "monthly" })).rejects.toThrow("network");
    expect(apiPost).toHaveBeenCalledTimes(1);
    expect(assign).not.toHaveBeenCalled();
  });
});

describe("startCreemOneTimeCheckout", () => {
  const assign = vi.fn();

  beforeEach(() => {
    apiPost.mockReset();
    assign.mockReset();
    vi.stubGlobal("window", { location: { assign } });
    vi.stubGlobal("localStorage", { removeItem: vi.fn() });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("records consent, then asks for the one-time order with the withdrawal acknowledgement", async () => {
    apiPost.mockImplementation(async (path: string) =>
      path === "/api/billing/checkout" ? { url: "https://checkout.creem.io/once" } : { recorded: true },
    );

    await startCreemOneTimeCheckout();

    expect(apiPost.mock.calls.map((c) => c[0])).toEqual(["/api/consent", "/api/billing/checkout"]);
    expect(apiPost.mock.calls[1][1]).toEqual({ planId: "one_time", withdrawalConsent: true });
    expect(assign).toHaveBeenCalledWith("https://checkout.creem.io/once");
  });
});
