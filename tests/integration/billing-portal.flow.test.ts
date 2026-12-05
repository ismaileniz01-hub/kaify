import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";

const createCreemPortal = vi.fn();
let creemCustomer: () => { customer_id: string } | null = () => null;
let creemSubscription: () => { customer_id: string } | null = () => null;

vi.mock("@/lib/supabase/admin", () => ({
  createAdminSupabaseClient: () => ({
    from: (table: string) => {
      if (table === "creem_customers") {
        return {
          select: () => ({
            eq: () => ({ maybeSingle: async () => ({ data: creemCustomer(), error: null }) }),
          }),
        };
      }
      if (table === "creem_subscriptions") {
        const chain = {
          eq: () => chain,
          order: () => chain,
          limit: () => chain,
          maybeSingle: async () => ({ data: creemSubscription(), error: null }),
        };
        return { select: () => chain };
      }
      throw new Error(`unexpected table ${table}`);
    },
  }),
}));

vi.mock("@/lib/billing/creem-server", () => ({
  cancelCreemSubscription: vi.fn(),
  getCreemSubscription: vi.fn(),
  createCreemPortalLink: (...args: unknown[]) => createCreemPortal(...args),
}));

import { createCustomerPortalUrl } from "@/lib/services/billing-portal.service";

beforeEach(() => {
  createCreemPortal.mockReset();
  creemCustomer = () => null;
  creemSubscription = () => null;
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("createCustomerPortalUrl (Creem)", () => {
  it("answers NOT_FOUND when no Creem customer is mirrored for the user", async () => {
    vi.stubEnv("CREEM_API_KEY", "creem_test_key");
    await expect(createCustomerPortalUrl("user-1")).rejects.toMatchObject({
      code: "NOT_FOUND",
    } satisfies Partial<ApiError>);
    expect(createCreemPortal).not.toHaveBeenCalled();
  });

  it("answers SERVICE_UNAVAILABLE when Creem is not configured", async () => {
    vi.stubEnv("CREEM_API_KEY", "");
    creemCustomer = () => ({ customer_id: "cust_1" });
    await expect(createCustomerPortalUrl("user-1")).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
    });
  });

  it("mints the portal link for the user's own Creem customer", async () => {
    vi.stubEnv("CREEM_API_KEY", "creem_test_key");
    creemCustomer = () => ({ customer_id: "cust_1" });
    createCreemPortal.mockResolvedValue("https://creem.example/portal");
    await expect(createCustomerPortalUrl("user-1")).resolves.toBe("https://creem.example/portal");
    expect(createCreemPortal).toHaveBeenCalledWith("cust_1");
  });

  it("never opens another account's Creem portal through a subscription's customer id (K-039)", async () => {
    vi.stubEnv("CREEM_API_KEY", "creem_test_key");
    creemSubscription = () => ({ customer_id: "cust_shared" });
    createCreemPortal.mockResolvedValue("https://creem.example/portal");
    await expect(createCustomerPortalUrl("user-2")).rejects.toBeDefined();
    expect(createCreemPortal).not.toHaveBeenCalled();
  });
});
