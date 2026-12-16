/**
 * Live: the monthly allowance renews on the day the member subscribed.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  cleanupTestUsers,
  createServiceClient,
  createTestUser,
  dbTestsEnabled,
  type TestUser,
} from "./setup";

type Month = { period_start: string; resets_at: string };

describe.skipIf(!dbTestsEnabled())("usage_billing_month (live)", () => {
  let admin: SupabaseClient;
  let member: TestUser;
  const month = async (): Promise<Month> => {
    const { data, error } = await admin.rpc("usage_billing_month", { p_user_id: member.user.id });
    expect(error).toBeNull();
    return (Array.isArray(data) ? data[0] : data) as Month;
  };
  const day = (iso: string) => new Date(iso).getUTCDate();
  const lastDay = (iso: string) => {
    const d = new Date(iso);
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  };

  beforeAll(async () => {
    admin = createServiceClient();
    member = await createTestUser("USER_A", admin);
  }, 120_000);

  afterAll(async () => {
    // Its subscriptions go with it.
    await admin.from("creem_customers").delete().eq("user_id", member.user.id);
    await cleanupTestUsers([member]);
  }, 60_000);

  it("is the calendar month without a subscription", async () => {
    await admin.from("profiles").update({ tier_started_at: null }).eq("id", member.user.id);
    const { period_start, resets_at } = await month();
    expect(day(period_start)).toBe(1);
    expect(day(resets_at)).toBe(1);
  });

  it.each([15, 31])("starts on day %i of the subscription, in short months on the last day", async (anchor) => {
    const customer = await admin
      .from("creem_customers")
      .upsert({ customer_id: `cust_month_${member.user.id}`, user_id: member.user.id });
    expect(customer.error).toBeNull();
    const { error } = await admin.from("creem_subscriptions").upsert({
      subscription_id: `sub_month_${member.user.id}`,
      customer_id: `cust_month_${member.user.id}`,
      user_id: member.user.id,
      status: "active",
      product_id: "prod_test",
      created_at: `2026-01-${anchor}T10:00:00Z`,
    });
    expect(error).toBeNull();
    const { period_start, resets_at } = await month();
    expect(day(period_start)).toBe(Math.min(anchor, lastDay(period_start)));
    expect(day(resets_at)).toBe(Math.min(anchor, lastDay(resets_at)));
    expect(Date.parse(period_start)).toBeLessThanOrEqual(Date.now());
    expect(Date.parse(resets_at)).toBeGreaterThan(Date.now());
  });

  it("counts, refunds and reports in that month", async () => {
    await admin.from("profiles").update({ tier: "essential" }).eq("id", member.user.id);
    const { resets_at, period_start } = await month();
    const used = await admin.rpc("check_and_increment_usage", {
      p_user_id: member.user.id,
      p_resource: "text_tokens",
      p_amount: 1000,
    });
    expect(used.error).toBeNull();
    expect(used.data).toMatchObject({ allowed: true, used: 1000 });
    const status = await member.client.rpc("get_usage_status");
    expect(Date.parse(status.data.text_tokens.resets_at)).toBe(Date.parse(resets_at));
    const refund = await admin.rpc("refund_usage", {
      p_user_id: member.user.id,
      p_resource: "text_tokens",
      p_amount: 400,
    });
    expect(refund.error).toBeNull();
    const { data } = await admin
      .from("user_usage_counters")
      .select("text_tokens_used, text_period_start")
      .eq("user_id", member.user.id)
      .single();
    expect(data).toMatchObject({ text_period_start: period_start });
    expect(Number(data!.text_tokens_used)).toBe(600);
  });

  it("members cannot ask for another member's month", async () => {
    const { error } = await member.client.rpc("usage_billing_month", { p_user_id: member.user.id });
    expect(error).not.toBeNull();
  });
});
