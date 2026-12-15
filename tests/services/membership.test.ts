/**
 * The membership page's server side: what the member sees, and that cancel,
 * resume and plan changes only ever touch their own running subscription.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  rows: [] as Array<Record<string, unknown>>,
  customer: null as { customer_id: string } | null,
  tier: "essential" as string | null,
  updates: [] as Array<Record<string, unknown>>,
  cancel: vi.fn(),
  resume: vi.fn(),
  change: vi.fn(),
  list: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: async () => ({
    from: () => {
      const q = {
        select: () => q,
        eq: () => q,
        order: () => q,
        limit: async () => ({ data: h.rows, error: null }),
        maybeSingle: async () => ({ data: h.customer, error: null }),
      };
      return q;
    },
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminSupabaseClient: () => ({
    from: () => ({
      update: (values: Record<string, unknown>) => ({
        eq: async (_: string, id: string) => {
          h.updates.push({ id, ...values });
          const row = h.rows.find((r) => r.subscription_id === id);
          if (row) Object.assign(row, values);
          return { error: null };
        },
      }),
    }),
  }),
}));
vi.mock("@/lib/services/profile.service", () => ({
  getOwnProfile: async () => ({ tier: h.tier, tierExpiresAt: null }),
}));
vi.mock("@/lib/billing/creem-config", () => ({
  isCreemServerConfigured: () => true,
  getCreemProductId: (plan: string, cycle: string) => `prod_${plan}_${cycle}`,
  creemProductInfo: (id: string | null) => {
    const [, tier, cycle] = (id ?? "").split("_");
    return cycle ? { tier, cycle } : null;
  },
}));
vi.mock("@/lib/billing/creem-server", () => ({
  cancelCreemSubscription: h.cancel,
  resumeCreemSubscription: h.resume,
  changeCreemSubscriptionProduct: h.change,
  listCreemTransactions: h.list,
}));

import {
  cancelAtPeriodEnd,
  changePlan,
  getSubscriptionLifecycle,
  listPayments,
  resumeSubscription,
} from "@/lib/services/billing-lifecycle.service";

const END = "2027-01-15T00:00:00Z";
const sub = (over: Record<string, unknown> = {}) => ({
  subscription_id: "sub_1",
  status: "active",
  product_id: "prod_essential_monthly",
  current_period_end: END,
  updated_at: new Date().toISOString(),
  ...over,
});

beforeEach(() => {
  h.rows = [sub()];
  h.customer = null;
  h.tier = "essential";
  h.updates = [];
  for (const fn of [h.cancel, h.resume, h.change, h.list]) fn.mockReset();
  h.change.mockResolvedValue({ status: "active" });
});

describe("what the member sees", () => {
  it("a running plan renews and can be managed", async () => {
    expect(await getSubscriptionLifecycle("u1")).toMatchObject({
      planId: "essential",
      interval: "monthly",
      renewsAt: END,
      endsAt: null,
      manageable: true,
      paymentIssue: false,
    });
  });

  it("a scheduled cancel ends instead of renewing", async () => {
    h.rows = [sub({ status: "scheduled_cancel" })];
    expect(await getSubscriptionLifecycle("u1")).toMatchObject({
      renewsAt: null,
      endsAt: END,
      scheduledChange: "cancel",
      manageable: true,
    });
  });

  it.each(["past_due", "expired", "unpaid"])("%s is a payment issue", async (status) => {
    h.rows = [sub({ status })];
    expect(await getSubscriptionLifecycle("u1")).toMatchObject({ paymentIssue: true, manageable: false });
  });

  it("lifetime Premium has nothing to pay, even with an old failed plan", async () => {
    h.tier = "premium_max";
    h.rows = [sub({ status: "expired" }), sub({ subscription_id: "lifetime:ord_1", product_id: "x" })];
    expect(await getSubscriptionLifecycle("u1")).toMatchObject({
      lifetime: true,
      paymentIssue: false,
      interval: null,
      manageable: false,
    });
  });

  it("no subscription and no plan", async () => {
    h.tier = null;
    h.rows = [];
    expect(await getSubscriptionLifecycle("u1")).toMatchObject({ status: "none", paid: false, manageable: false });
  });
});

describe("cancel and resume", () => {
  it("cancels at the period end and can be taken back", async () => {
    await cancelAtPeriodEnd("u1");
    expect(h.cancel).toHaveBeenCalledWith("sub_1", "scheduled");
    expect((await getSubscriptionLifecycle("u1")).scheduledChange).toBe("cancel");
    await resumeSubscription("u1");
    expect(h.resume).toHaveBeenCalledWith("sub_1");
    expect((await getSubscriptionLifecycle("u1")).renewsAt).toBe(END);
  });

  it("never cancels a lifetime order", async () => {
    h.rows = [sub({ subscription_id: "lifetime:ord_1" })];
    await expect(cancelAtPeriodEnd("u1")).rejects.toMatchObject({ code: "CONFLICT" });
    expect(h.cancel).not.toHaveBeenCalled();
  });

  it("keeps the old state when Creem refuses", async () => {
    h.cancel.mockRejectedValue(new Error("boom"));
    await expect(cancelAtPeriodEnd("u1")).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
    expect(h.updates).toEqual([]);
  });
});

describe("plan change", () => {
  it("keeps the billing interval and leaves access to the webhook", async () => {
    h.rows = [sub({ product_id: "prod_essential_yearly" })];
    await changePlan("u1", "pro");
    expect(h.change).toHaveBeenCalledWith("sub_1", "prod_pro_yearly");
    expect(h.updates).toEqual([]);
  });

  it.each([
    ["the same plan", sub(), "essential"],
    ["a plan set to end", sub({ status: "scheduled_cancel" }), "pro"],
    ["a failed payment", sub({ status: "past_due" }), "pro"],
  ] as const)("refuses for %s", async (_, row, plan) => {
    h.rows = [row];
    await expect(changePlan("u1", plan)).rejects.toMatchObject({ code: "CONFLICT" });
    expect(h.change).not.toHaveBeenCalled();
  });

  it("reports a payment that did not go through", async () => {
    h.change.mockResolvedValue({ status: "past_due" });
    await expect(changePlan("u1", "pro")).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
  });
});

describe("payments", () => {
  it("asks Creem only for the member's own customer", async () => {
    expect(await listPayments("u1")).toEqual([]);
    expect(h.list).not.toHaveBeenCalled();
    h.customer = { customer_id: "cust_1" };
    const tx = { currency: "USD", created_at: "2026-12-15T00:00:00Z", amount: 1499 };
    h.list.mockResolvedValue([
      { ...tx, id: "a", status: "paid" },
      { ...tx, id: "b", status: "refunded" },
      { ...tx, id: "c", status: "declined" },
      { ...tx, id: "d", status: "pending" },
    ]);
    expect((await listPayments("u1")).map((p) => [p.id, p.status, p.amount])).toEqual([
      ["a", "paid", 14.99],
      ["b", "refunded", 14.99],
      ["c", "failed", 14.99],
    ]);
    expect(h.list).toHaveBeenCalledWith("cust_1");
  });
});
