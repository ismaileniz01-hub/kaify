/**
 * K-032: the usage counter behind every AI quota (chat tokens, photos) was at
 * 0% coverage. These pin how database answers become API errors: an unpaid
 * account is "no plan" (not a 500), and other failures never read as success.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabaseClient: () => ({ rpc }) }));
vi.mock("@/lib/supabase/server", () => ({ createServerSupabaseClient: async () => ({ rpc }) }));

const { checkAndIncrementUsage, refundUsage, getUsageStatus } = await import(
  "@/lib/services/usage-limit.service"
);

const USER = "33333333-3333-4333-8333-333333333333";
const ALLOWED = {
  allowed: true,
  warning_trigger: "LIMIT_80",
  resource: "text_tokens",
  tier: "pro",
  used: 81,
  limit: 100,
  remaining: 19,
  percent: 81,
};

beforeEach(() => rpc.mockReset());

describe("checkAndIncrementUsage (K-032)", () => {
  it("passes the amount to the atomic counter and returns its verdict", async () => {
    rpc.mockResolvedValue({ data: ALLOWED, error: null });
    await expect(checkAndIncrementUsage({ userId: USER, resource: "text_tokens", amount: 500 })).resolves.toEqual(ALLOWED);
    expect(rpc).toHaveBeenCalledWith("check_and_increment_usage", {
      p_user_id: USER,
      p_resource: "text_tokens",
      p_amount: 500,
    });
  });

  it("defaults to one unit (one photo)", async () => {
    rpc.mockResolvedValue({ data: ALLOWED, error: null });
    await checkAndIncrementUsage({ userId: USER, resource: "leo_photo" });
    expect(rpc.mock.calls[0]![1]).toMatchObject({ p_amount: 1 });
  });

  it("turns 'no tier limits' into QUOTA_EXCEEDED with LIMIT_100, not a server error", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "P0001", message: "tier limits not configured for tier" } });
    await expect(checkAndIncrementUsage({ userId: USER, resource: "maya_photo" })).rejects.toMatchObject({
      code: "QUOTA_EXCEEDED",
      details: { warning_trigger: "LIMIT_100", resource: "maya_photo", used: 0, limit: 0 },
    });
  });

  it("maps other raised errors to VALIDATION_ERROR and unknown failures to INTERNAL_ERROR", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "P0002", message: "invalid resource" } });
    await expect(checkAndIncrementUsage({ userId: USER, resource: "text_tokens" })).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
    rpc.mockResolvedValueOnce({ data: null, error: { code: "57014", message: "timeout" } });
    await expect(checkAndIncrementUsage({ userId: USER, resource: "text_tokens" })).rejects.toMatchObject({
      code: "INTERNAL_ERROR",
    });
  });

  it("never treats an empty answer as allowed", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    await expect(checkAndIncrementUsage({ userId: USER, resource: "text_tokens" })).rejects.toMatchObject({
      code: "INTERNAL_ERROR",
    });
  });
});

describe("refundUsage and getUsageStatus (K-032)", () => {
  it("refunds through the refund RPC and does not throw if it fails", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "down" } });
    await expect(refundUsage({ userId: USER, resource: "leo_photo" })).resolves.toBeUndefined();
    expect(rpc).toHaveBeenCalledWith("refund_usage", { p_user_id: USER, p_resource: "leo_photo", p_amount: 1 });
  });

  it("reports a failed status read as an error instead of empty limits", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "boom" } });
    await expect(getUsageStatus()).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
    rpc.mockResolvedValue({ data: null, error: null });
    await expect(getUsageStatus()).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
  });
});
