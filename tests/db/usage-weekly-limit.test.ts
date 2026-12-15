/**
 * Live: chat tokens have a weekly share of the month; a busy day never stops chat.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  cleanupTestUsers,
  createServiceClient,
  createTestUser,
  dbTestsEnabled,
  type TestUser,
} from "./setup";

describe.skipIf(!dbTestsEnabled())("weekly chat allowance (live)", () => {
  let admin: SupabaseClient;
  let member: TestUser;
  let month: number;
  let week: number;

  const spend = async (amount: number) => {
    const { data, error } = await admin.rpc("check_and_increment_usage", {
      p_user_id: member.user.id,
      p_resource: "text_tokens",
      p_amount: amount,
    });
    expect(error).toBeNull();
    return data;
  };
  const status = async () => {
    const { data, error } = await member.client.rpc("get_usage_status");
    expect(error).toBeNull();
    return data;
  };
  const set = async (row: Record<string, unknown>) => {
    const { error } = await admin.from("user_usage_counters").update(row).eq("user_id", member.user.id);
    expect(error).toBeNull();
  };

  beforeAll(async () => {
    admin = createServiceClient();
    member = await createTestUser("USER_A", admin);
    await admin.from("profiles").update({ tier: "essential" }).eq("id", member.user.id);
    const { data } = await admin
      .from("tier_limits")
      .select("monthly_text_tokens")
      .eq("tier", "essential")
      .single();
    month = Number(data!.monthly_text_tokens);
    week = Math.floor(month / 4);
  }, 120_000);

  beforeEach(async () => {
    await admin.from("user_usage_counters").delete().eq("user_id", member.user.id);
  });

  afterAll(async () => {
    await cleanupTestUsers([member]);
  }, 60_000);

  it("stops at a quarter of the month and says it is the week", async () => {
    expect(await spend(week - 100)).toMatchObject({ allowed: true, period: "week", limit: week, remaining: 100 });
    const refused = await spend(500);
    expect(refused).toMatchObject({ allowed: false, period: "week", remaining: 100 });
    expect(new Date(refused.resets_at).getUTCDay()).toBe(1);
    expect(Date.parse(refused.resets_at)).toBeGreaterThan(Date.now());
    // A refusal counts nothing.
    expect(await status()).toMatchObject({ text_tokens: { used: week - 100 }, text_week: { used: week - 100 } });
  });

  it("starts over in a new week while the month goes on", async () => {
    await spend(week);
    await set({ text_week_start: "2026-01-05", text_day: "2026-01-05" });
    expect(await spend(1000)).toMatchObject({ allowed: true, period: "week", used: 1000 });
    expect(await status()).toMatchObject({
      text_tokens: { used: week + 1000 },
      text_week: { used: 1000 },
      text_day: { used: 1000 },
    });
  });

  it("the month still stops chat when less of it is left than of the week", async () => {
    await spend(1);
    await set({ text_tokens_used: month - 200, text_week_used: 0, text_day_used: 0 });
    expect(await spend(500)).toMatchObject({ allowed: false, period: "month", limit: month, remaining: 200 });
  });

  it("a day past its even share is only reported", async () => {
    const share = Number((await status()).text_day.limit);
    expect(share).toBeGreaterThanOrEqual(Math.floor(week / 7));
    expect(share).toBeLessThanOrEqual(week);
    // Half the week in one day is never refused.
    expect(await spend(Math.floor(week / 2))).toMatchObject({ allowed: true });
    const after = await status();
    expect(Number(after.text_day.used)).toBe(Math.floor(week / 2));
    // Today's share does not shrink while today is being used.
    expect(Number(after.text_day.limit)).toBe(share);
  });

  it("a refund gives back the week and the day too", async () => {
    await spend(1000);
    const { error } = await admin.rpc("refund_usage", {
      p_user_id: member.user.id,
      p_resource: "text_tokens",
      p_amount: 400,
    });
    expect(error).toBeNull();
    expect(await status()).toMatchObject({
      text_tokens: { used: 600 },
      text_week: { used: 600 },
      text_day: { used: 600 },
    });
  });
});
