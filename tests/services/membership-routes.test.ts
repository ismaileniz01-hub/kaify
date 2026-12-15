/**
 * The membership routes and what they send to Creem: guards on the money
 * moving call, only known input, and no second plan while one is running.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Handler = (ctx: { user: { id: string; email?: string }; request: Request }) => Promise<unknown>;
type Route = Handler & { options: Record<string, unknown> };

const h = vi.hoisted(() => ({
  cancel: vi.fn(),
  resume: vi.fn(),
  change: vi.fn(),
  payments: vi.fn(),
  live: [] as unknown[],
  filter: "",
}));

vi.mock("@/lib/api/route-handler", () => ({
  defineRoute: (options: Record<string, unknown>, handler: Handler) =>
    Object.assign((ctx: Parameters<Handler>[0]) => handler(ctx), { options }),
}));
vi.mock("@/lib/services/billing-lifecycle.service", () => ({
  cancelAtPeriodEnd: h.cancel,
  resumeSubscription: h.resume,
  changePlan: h.change,
  listPayments: h.payments,
  getSubscriptionLifecycle: async () => ({ status: "active" }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminSupabaseClient: () => ({
    from: () => {
      const q = {
        select: () => q,
        eq: () => q,
        or: (filter: string) => {
          h.filter = filter;
          return q;
        },
        limit: async () => ({ data: h.live, error: null }),
        maybeSingle: async () => ({ data: null, error: null }),
      };
      return q;
    },
  }),
}));

import * as subscription from "@/app/api/billing/subscription/route";
import * as paymentsRoute from "@/app/api/billing/payments/route";
import * as checkout from "@/app/api/billing/checkout/route";
import {
  cancelCreemSubscription,
  changeCreemSubscriptionProduct,
  listCreemTransactions,
  resumeCreemSubscription,
} from "@/lib/billing/creem-server";

const POST = subscription.POST as unknown as Route;
const PATCH = subscription.PATCH as unknown as Route;
const PAYMENTS = paymentsRoute.GET as unknown as Route;
const CHECKOUT = checkout.POST as unknown as Route;
const user = { id: "u1", email: "member@example.com" };
const request = (body: unknown) =>
  new Request("http://localhost/x", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

const fetchMock = vi.fn();
const sent = () => {
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  return { path: url.replace(/^https?:\/\/[^/]+\/v1/, ""), method: init.method, body: init.body && JSON.parse(String(init.body)) };
};

beforeEach(() => {
  for (const fn of [h.cancel, h.resume, h.change, h.payments, fetchMock]) fn.mockReset();
  h.live = [];
  fetchMock.mockImplementation(async () => new Response(JSON.stringify({ id: "x", status: "active" })));
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("CREEM_API_KEY", "creem_test_not-a-secret");
  vi.stubEnv("CREEM_WEBHOOK_SECRET", "not-a-secret");
  vi.stubEnv("CREEM_PRODUCT_PRO", "prod_pro_month");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("membership routes", () => {
  it("cancel and resume act on the signed-in member", async () => {
    await POST({ user, request: request({ action: "cancel" }) });
    expect(h.cancel).toHaveBeenCalledWith("u1");
    await POST({ user, request: request({ action: "resume" }) });
    expect(h.resume).toHaveBeenCalledWith("u1");
  });

  it("a plan change needs the extra identity check", async () => {
    expect(PATCH.options).toMatchObject({ auth: "user", requireCsrf: true, sensitiveAction: true });
    expect(await PATCH({ user, request: request({ planId: "pro" }) })).toEqual({ accepted: true });
    expect(h.change).toHaveBeenCalledWith("u1", "pro");
  });

  it("refuses unknown input", async () => {
    await expect(POST({ user, request: request({ action: "delete" }) })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(PATCH({ user, request: request({ planId: "one_time" }) })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(h.change).not.toHaveBeenCalled();
  });

  it("lists the member's own payments", async () => {
    h.payments.mockResolvedValue([]);
    expect(await PAYMENTS({ user, request: request({}) })).toEqual([]);
    expect(h.payments).toHaveBeenCalledWith("u1");
  });
});

describe("buying while a plan runs or can still be collected", () => {
  const buy = () =>
    CHECKOUT({ user, request: request({ planId: "pro", interval: "monthly", withdrawalConsent: true }) });

  it("is refused, and nothing reaches Creem", async () => {
    h.live = [{ subscription_id: "sub_1" }];
    await expect(buy()).rejects.toMatchObject({ code: "CONFLICT" });
    expect(h.filter).toContain("status.in.(active,scheduled_cancel,past_due)");
    expect(h.filter).toContain("status.in.(expired,unpaid),updated_at.gte.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("opens the checkout otherwise", async () => {
    fetchMock.mockImplementation(
      async () => new Response(JSON.stringify({ id: "ch_1", checkout_url: "https://checkout.creem.io/ch_1" })),
    );
    expect(await buy()).toMatchObject({ url: "https://checkout.creem.io/ch_1" });
    expect(sent().body).toMatchObject({ product_id: "prod_pro_month", metadata: { user_id: "u1", plan: "pro" } });
  });
});

describe("what Creem receives", () => {
  it("a scheduled cancel ends the plan, an immediate one does not wait", async () => {
    await cancelCreemSubscription("sub_1", "scheduled");
    expect(sent()).toEqual({
      path: "/subscriptions/sub_1/cancel",
      method: "POST",
      body: { mode: "scheduled", onExecute: "cancel" },
    });
    fetchMock.mockClear();
    await cancelCreemSubscription("sub_1", "immediate");
    expect(sent().body).toEqual({ mode: "immediate" });
  });

  it("resume and plan change", async () => {
    await resumeCreemSubscription("sub_1");
    expect(sent()).toMatchObject({ path: "/subscriptions/sub_1/resume", method: "POST" });
    fetchMock.mockClear();
    await changeCreemSubscriptionProduct("sub_1", "prod_2");
    expect(sent()).toEqual({
      path: "/subscriptions/sub_1/upgrade",
      method: "POST",
      body: { product_id: "prod_2", update_behavior: "proration-charge-immediately" },
    });
  });

  it("payments of one customer, and an empty list for an odd answer", async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ items: [{ id: "t1" }] })));
    expect(await listCreemTransactions("cust 1")).toEqual([{ id: "t1" }]);
    expect(sent().path).toContain("customer_id=cust+1");
    fetchMock.mockImplementation(async () => new Response("{}"));
    expect(await listCreemTransactions("cust_1")).toEqual([]);
  });

  it("a refusal is an error", async () => {
    fetchMock.mockImplementation(async () => new Response("no", { status: 422 }));
    await expect(changeCreemSubscriptionProduct("sub_1", "prod_2")).rejects.toMatchObject({ status: 422 });
  });
});
