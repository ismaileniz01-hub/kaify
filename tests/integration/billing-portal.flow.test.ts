import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";

const maybeSingle = vi.fn();
const order = vi.fn();
const createPortal = vi.fn();
const createCreemPortal = vi.fn();
let creemSubscription: () => { customer_id: string } | null = () => null;

vi.mock("@/lib/supabase/admin", () => ({
  createAdminSupabaseClient: () => ({
    from: (table: string) => {
      if (table === "creem_customers") {
        return {
          select: () => ({
            eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }),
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
      if (table === "paddle_customers") {
        return {
          select: () => ({
            eq: () => ({ maybeSingle }),
          }),
        };
      }
      if (table === "paddle_subscriptions") {
        return {
          select: () => ({
            eq: () => ({
              order: (...args: unknown[]) => order(...args),
            }),
          }),
        };
      }
      throw new Error(`unexpected table ${table}`);
    },
  }),
}));

vi.mock("@/lib/billing/paddle-server", () => ({
  isPaddleServerConfigured: () => Boolean(process.env.PADDLE_API_KEY?.trim()),
  getPaddleServerClient: () => ({
    customerPortalSessions: {
      create: (...args: unknown[]) => createPortal(...args),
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
  maybeSingle.mockReset();
  order.mockReset();
  createPortal.mockReset();
  createCreemPortal.mockReset();
  creemSubscription = () => null;
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("createCustomerPortalUrl", () => {
  it("throws SERVICE_UNAVAILABLE when Paddle API key missing", async () => {
    vi.stubEnv("PADDLE_API_KEY", "");
    await expect(createCustomerPortalUrl("user-1")).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
    } satisfies Partial<ApiError>);
  });

  it("throws NOT_FOUND when no mirrored Paddle customer", async () => {
    vi.stubEnv("PADDLE_API_KEY", "pdl_test");
    maybeSingle.mockResolvedValue({ data: null, error: null });
    await expect(createCustomerPortalUrl("user-1")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("mints a portal URL from customer + subscription ids", async () => {
    vi.stubEnv("PADDLE_API_KEY", "pdl_test");
    maybeSingle.mockResolvedValue({
      data: { customer_id: "ctm_123" },
      error: null,
    });
    order.mockResolvedValue({
      data: [{ subscription_id: "sub_a" }, { subscription_id: "sub_b" }],
      error: null,
    });
    createPortal.mockResolvedValue({
      urls: { general: { overview: "https://paddle.example/portal" } },
    });

    await expect(createCustomerPortalUrl("user-1")).resolves.toBe(
      "https://paddle.example/portal",
    );
    expect(createPortal).toHaveBeenCalledWith("ctm_123", ["sub_a", "sub_b"]);
  });

  it("answers NOT_FOUND when every Paddle subscription has ended", async () => {
    vi.stubEnv("PADDLE_API_KEY", "pdl_test");
    maybeSingle.mockResolvedValue({ data: { customer_id: "ctm_old" }, error: null });
    order.mockResolvedValue({
      data: [{ subscription_id: "sub_old", status: "canceled" }],
      error: null,
    });
    await expect(createCustomerPortalUrl("user-1")).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(createPortal).not.toHaveBeenCalled();
  });

  it("turns a Paddle API failure into SERVICE_UNAVAILABLE, not a 500", async () => {
    vi.stubEnv("PADDLE_API_KEY", "pdl_test");
    maybeSingle.mockResolvedValue({ data: { customer_id: "ctm_123" }, error: null });
    order.mockResolvedValue({
      data: [{ subscription_id: "sub_a", status: "active" }],
      error: null,
    });
    createPortal.mockRejectedValue(new Error("URL called is invalid."));
    await expect(createCustomerPortalUrl("user-1")).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
    });
  });
});

describe("createCustomerPortalUrl (Creem, K-039)", () => {
  it("finds the Creem customer through the user's subscription when the customer row is another account's", async () => {
    vi.stubEnv("CREEM_API_KEY", "creem_test_key");
    creemSubscription = () => ({ customer_id: "cust_shared" });
    createCreemPortal.mockResolvedValue("https://creem.example/portal");
    await expect(createCustomerPortalUrl("user-2")).resolves.toBe("https://creem.example/portal");
    expect(createCreemPortal).toHaveBeenCalledWith("cust_shared");
  });
});
