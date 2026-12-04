import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";

const eq = vi.fn();
const creemEq = vi.fn();
const cancelSub = vi.fn();
const cancelCreem = vi.fn();
const getCreem = vi.fn();
const getPaddle = vi.fn();

vi.mock("@/lib/supabase/admin", () => ({
  createAdminSupabaseClient: () => ({
    from: (table: string) => {
      if (table === "creem_subscriptions") {
        return { select: () => ({ eq: creemEq }) };
      }
      if (table === "paddle_subscriptions") {
        return {
          select: () => ({ eq }),
        };
      }
      throw new Error(`unexpected table ${table}`);
    },
  }),
}));

vi.mock("@/lib/billing/paddle-server", () => ({
  isPaddleServerConfigured: () => Boolean(process.env.PADDLE_API_KEY?.trim()),
  getPaddleServerClient: () => ({
    subscriptions: {
      cancel: (...args: unknown[]) => cancelSub(...args),
      get: (...args: unknown[]) => getPaddle(...args),
    },
  }),
}));

vi.mock("@/lib/billing/creem-server", () => ({
  cancelCreemSubscription: (...args: unknown[]) => cancelCreem(...args),
  getCreemSubscription: (...args: unknown[]) => getCreem(...args),
  createCreemPortalLink: vi.fn(),
}));

import { cancelUserSubscriptionsImmediately } from "@/lib/services/billing-portal.service";

beforeEach(() => {
  eq.mockReset();
  cancelSub.mockReset();
  cancelCreem.mockReset();
  getCreem.mockReset();
  getPaddle.mockReset();
  creemEq.mockReset();
  creemEq.mockResolvedValue({ data: [], error: null });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("cancelUserSubscriptionsImmediately", () => {
  it("no-ops when there are no live subscriptions", async () => {
    eq.mockResolvedValue({
      data: [{ subscription_id: "sub_old", status: "canceled" }],
      error: null,
    });
    await expect(cancelUserSubscriptionsImmediately("user-1")).resolves.toBeUndefined();
    expect(cancelSub).not.toHaveBeenCalled();
  });

  it("throws SERVICE_UNAVAILABLE when live subs exist but Paddle is not configured", async () => {
    vi.stubEnv("PADDLE_API_KEY", "");
    eq.mockResolvedValue({
      data: [{ subscription_id: "sub_live", status: "active" }],
      error: null,
    });
    await expect(cancelUserSubscriptionsImmediately("user-1")).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
    } satisfies Partial<ApiError>);
    expect(cancelSub).not.toHaveBeenCalled();
  });

  it("cancels live subscriptions immediately", async () => {
    vi.stubEnv("PADDLE_API_KEY", "pdl_test");
    eq.mockResolvedValue({
      data: [
        { subscription_id: "sub_live", status: "active" },
        { subscription_id: "sub_done", status: "canceled" },
      ],
      error: null,
    });
    cancelSub.mockResolvedValue({});
    await cancelUserSubscriptionsImmediately("user-1");
    expect(cancelSub).toHaveBeenCalledTimes(1);
    expect(cancelSub).toHaveBeenCalledWith("sub_live", { effectiveFrom: "immediately" });
  });

  it("throws CONFLICT when Paddle cancel fails", async () => {
    vi.stubEnv("PADDLE_API_KEY", "pdl_test");
    eq.mockResolvedValue({
      data: [{ subscription_id: "sub_live", status: "active" }],
      error: null,
    });
    cancelSub.mockRejectedValue(new Error("paddle 500"));
    await expect(cancelUserSubscriptionsImmediately("user-1")).rejects.toMatchObject({
      code: "CONFLICT",
    });
  });
});

describe("cancelUserSubscriptionsImmediately (Creem)", () => {
  it("cancels live Creem subscriptions immediately", async () => {
    vi.stubEnv("CREEM_API_KEY", "creem_test_key");
    creemEq.mockResolvedValue({
      data: [
        { subscription_id: "sub_creem_live", status: "active" },
        { subscription_id: "sub_creem_old", status: "canceled" },
      ],
      error: null,
    });
    eq.mockResolvedValue({ data: [], error: null });
    cancelCreem.mockResolvedValue({});
    await expect(cancelUserSubscriptionsImmediately("user-1")).resolves.toBeUndefined();
    expect(cancelCreem).toHaveBeenCalledTimes(1);
    expect(cancelCreem).toHaveBeenCalledWith("sub_creem_live", "immediate");
  });

  it("still cancels refunded/disputed rows, which Creem may keep billing", async () => {
    vi.stubEnv("CREEM_API_KEY", "creem_test_key");
    creemEq.mockResolvedValue({
      data: [
        { subscription_id: "sub_refunded", status: "refunded" },
        { subscription_id: "sub_disputed", status: "disputed" },
      ],
      error: null,
    });
    eq.mockResolvedValue({ data: [], error: null });
    cancelCreem.mockResolvedValue({});
    await expect(cancelUserSubscriptionsImmediately("user-1")).resolves.toBeUndefined();
    expect(cancelCreem).toHaveBeenCalledWith("sub_refunded", "immediate");
    expect(cancelCreem).toHaveBeenCalledWith("sub_disputed", "immediate");
  });

  it("refuses to delete while a live Creem subscription cannot be cancelled", async () => {
    vi.stubEnv("CREEM_API_KEY", "");
    creemEq.mockResolvedValue({
      data: [{ subscription_id: "sub_creem_live", status: "scheduled_cancel" }],
      error: null,
    });
    await expect(cancelUserSubscriptionsImmediately("user-1")).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
    } satisfies Partial<ApiError>);
  });
});

describe("K-044: a failed cancel is success only if the provider says it ended", () => {
  const live = (id: string) => ({ data: [{ subscription_id: id, status: "active" }], error: null });

  it("a Creem 404 (wrong endpoint, wrong mode) blocks deletion when the subscription is not confirmed ended", async () => {
    vi.stubEnv("CREEM_API_KEY", "creem_test_key");
    creemEq.mockResolvedValue(live("sub_creem_live"));
    eq.mockResolvedValue({ data: [], error: null });
    cancelCreem.mockRejectedValue(new Error("creem_http_404"));
    getCreem.mockRejectedValue(new Error("creem_http_404"));
    await expect(cancelUserSubscriptionsImmediately("user-1")).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("an error mentioning 'canceled' does not count when Creem still reports it active", async () => {
    vi.stubEnv("CREEM_API_KEY", "creem_test_key");
    creemEq.mockResolvedValue(live("sub_creem_live"));
    eq.mockResolvedValue({ data: [], error: null });
    cancelCreem.mockRejectedValue(new Error("subscription could not be canceled"));
    getCreem.mockResolvedValue({ id: "sub_creem_live", status: "active" });
    await expect(cancelUserSubscriptionsImmediately("user-1")).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("a Creem subscription that is already canceled lets deletion continue", async () => {
    vi.stubEnv("CREEM_API_KEY", "creem_test_key");
    creemEq.mockResolvedValue(live("sub_creem_live"));
    eq.mockResolvedValue({ data: [], error: null });
    cancelCreem.mockRejectedValue(new Error("creem_http_400"));
    getCreem.mockResolvedValue({ id: "sub_creem_live", status: "canceled" });
    await expect(cancelUserSubscriptionsImmediately("user-1")).resolves.toBeUndefined();
  });

  it("a Paddle 'not found' blocks deletion unless Paddle confirms the subscription is canceled", async () => {
    vi.stubEnv("PADDLE_API_KEY", "pdl_test");
    eq.mockResolvedValue(live("sub_live"));
    cancelSub.mockRejectedValue(new Error("entity not found"));
    getPaddle.mockResolvedValue({ id: "sub_live", status: "active" });
    await expect(cancelUserSubscriptionsImmediately("user-1")).rejects.toMatchObject({ code: "CONFLICT" });

    getPaddle.mockResolvedValue({ id: "sub_live", status: "canceled" });
    await expect(cancelUserSubscriptionsImmediately("user-1")).resolves.toBeUndefined();
  });
});
