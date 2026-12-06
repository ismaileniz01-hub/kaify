/** Referral rewards, user settings and the leaderboard service. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase, filterValue } from "../helpers/fake-supabase";

const db = createFakeSupabase();
const h = vi.hoisted(() => ({ auras: [] as string[], events: [] as string[], snapshot: null as unknown, countrySnapshot: null as unknown }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabaseClient: () => db.client }));
vi.mock("@/lib/supabase/server", () => ({ createServerSupabaseClient: async () => db.client }));
vi.mock("@/lib/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("@/lib/events/product", () => ({
  emitProductEvent: (e: { name: string }) => h.events.push(e.name),
  productEventIdempotencyKey: (parts: string[]) => parts.join(":"),
  hashReferralCampaignId: (code: string) => `h:${code}`,
}));
vi.mock("@/lib/services/market.service", () => ({
  applyMarketAura: async (_userId: string, aura: string) => {
    h.auras.push(aura);
    return { activeAura: aura };
  },
}));
vi.mock("@/lib/cache", () => ({
  cached: async (_k: string, _t: number, load: () => Promise<unknown>) => load(),
  cachedWithStale: async (_k: string, _t: number, _s: number, load: () => Promise<unknown>) => load(),
}));
vi.mock("@/lib/services/leaderboard-snapshot.service", () => ({
  readGlobalSnapshotEntries: async () => h.snapshot,
  readCountrySnapshotEntries: async () => h.countrySnapshot,
}));
vi.mock("@/lib/security/avatar-access-token", () => ({ publicAvatarSrc: (id: string) => `/api/avatar/${id}` }));
vi.mock("@/lib/privacy/mask-user-id", () => ({
  resolveLeaderboardUserId: (id: string, viewer?: string) => (id === viewer ? id : `masked-${id}`),
}));

import {
  claimReferralSkinReward,
  getReferralSkinClaimStatus,
  getReferralSummary,
  REFERRAL_SKIN_REWARD_ID,
  trackReferral,
} from "@/lib/services/referral.service";
import { getUserSettings, upsertUserSettings } from "@/lib/services/settings.service";
import {
  getCountryLeaderboard,
  getGlobalLeaderboard,
  getPublicCountryLeaderboard,
  getPublicGlobalLeaderboard,
} from "@/lib/services/leaderboard.service";

beforeEach(() => {
  db.reset();
  h.auras = [];
  h.events = [];
  h.snapshot = null;
  h.countrySnapshot = null;
});

describe("referrals", () => {
  it("an applied referral rewards the referrer with the skin and leaves the invitee's claim pending", async () => {
    db.queue("rpc:process_referral", {
      data: { applied: true, duplicate: false, bonus: 50, discount_applied: true, referrer_id: "ref1" },
      error: null,
    });
    db.queue("user_market_inventory:select", { data: null, error: null });
    db.queue("profiles:select", { data: { referred_by_code: "CODE" }, error: null });
    expect(await trackReferral({ referredId: "u1", code: "CODE" })).toEqual({
      applied: true,
      duplicate: false,
      bonus: 50,
      discountApplied: true,
      skinReward: REFERRAL_SKIN_REWARD_ID,
      skinClaimPending: true,
    });
    expect(db.callsTo("user_market_inventory", "upsert")[0].payload).toEqual([{ user_id: "ref1", item_id: "thunder" }]);
    expect(h.events).toEqual(["referral.signup_completed"]);
  });

  it("a velocity-capped referrer gets no skin", async () => {
    db.queue("rpc:process_referral", {
      data: { applied: true, duplicate: false, referrer_id: "ref1", referrer_rewarded: false },
      error: null,
    });
    const result = await trackReferral({ referredId: "u1", code: "CODE" });
    expect(result).toMatchObject({ bonus: 0, discountApplied: false, skinClaimPending: false });
    expect(db.callsTo("user_market_inventory", "upsert")).toHaveLength(0);
  });

  it.each([
    ["P0002", "NOT_FOUND"],
    ["P0001", "VALIDATION_ERROR"],
    ["XX000", "INTERNAL_ERROR"],
  ])("RPC error %s becomes %s", async (code, expected) => {
    db.queue("rpc:process_referral", { data: null, error: { code, message: "x" } });
    await expect(trackReferral({ referredId: "u1", code: "C" })).rejects.toMatchObject({ code: expected });
  });

  it("an empty RPC result is an error", async () => {
    db.queue("rpc:process_referral", { data: null, error: null });
    await expect(trackReferral({ referredId: "u1", code: "C" })).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
  });

  it("the invitee claims the skin once, then it is only equipped", async () => {
    db.queue("profiles:select", { data: { referred_by_code: "CODE" }, error: null });
    db.queue("user_market_inventory:select", { data: null, error: null }, { data: { item_id: "thunder" }, error: null });
    expect(await claimReferralSkinReward("u1")).toEqual({ claimed: true, alreadyOwned: false, skinId: "thunder", activeAura: "thunder" });
    expect(await claimReferralSkinReward("u1")).toEqual({ claimed: false, alreadyOwned: true, skinId: "thunder", activeAura: "thunder" });
    expect(h.auras).toEqual(["thunder", "thunder"]);
  });

  it("no referral means no reward", async () => {
    expect(await getReferralSkinClaimStatus("u1")).toEqual({ eligible: false, claimed: false, skinId: "thunder", referredByCode: null });
    await expect(claimReferralSkinReward("u1")).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("the summary counts the user's referrals", async () => {
    db.queue("profiles:select", { data: { referral_code: "MINE", referred_by_code: null }, error: null });
    db.queue("referrals:select", { data: null, error: null, count: 4 });
    expect(await getReferralSummary("u1")).toEqual({ referralCode: "MINE", referredByCode: null, referredCount: 4, skinClaimEligible: false });
    expect(filterValue(db.callsTo("referrals")[0], "eq", "referrer_id")).toBe("u1");
  });

  it("summary errors become INTERNAL_ERROR", async () => {
    await expect(getReferralSummary("u1")).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
    db.queue("profiles:select", { data: { referral_code: "MINE", referred_by_code: null }, error: null });
    db.queue("referrals:select", { data: null, error: { message: "x" } });
    await expect(getReferralSummary("u1")).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
  });
});

const settingsRow = {
  workout_reminders: false,
  water_reminder: true,
  sound_effects: false,
  chat_sounds: true,
  unit_system: "imperial",
  primary_goal: "lose_weight",
  goals_configured: true,
  daily_push_cap: 3,
};

describe("user settings", () => {
  it("defaults when the user has no settings row", async () => {
    db.queue("profiles:select", { data: { leaderboard_opt_out: true }, error: null });
    expect(await getUserSettings("u1")).toMatchObject({ workoutReminders: true, unitSystem: "metric", dailyPushCap: 8, leaderboardOptOut: true });
  });

  it("maps a stored row", async () => {
    db.queue("user_settings:select", { data: { ...settingsRow, primary_goal: "not-a-goal" }, error: null });
    expect(await getUserSettings("u1")).toMatchObject({
      workoutReminders: false,
      streakRiskReminders: false,
      waterReminder: true,
      unitSystem: "imperial",
      primaryGoal: null,
      goalsConfigured: true,
      dailyPushCap: 3,
      leaderboardOptOut: false,
    });
  });

  it("a streak toggle writes workout_reminders and logs the preference change", async () => {
    db.queue("user_settings:upsert", { data: settingsRow, error: null });
    const result = await upsertUserSettings("u1", { streakRiskReminders: false, unitSystem: "imperial", quietHoursStart: 22 });
    expect(db.callsTo("user_settings", "upsert")[0].payload).toEqual({
      user_id: "u1",
      workout_reminders: false,
      unit_system: "imperial",
      quiet_hours_start: 22,
    });
    expect(result.unitSystem).toBe("imperial");
    expect(h.events).toEqual(["notification.preference_changed"]);
  });

  it("only the leaderboard flag updates the profile and re-reads settings", async () => {
    await upsertUserSettings("u1", { leaderboardOptOut: true });
    expect(db.callsTo("profiles", "update")[0].payload).toEqual({ leaderboard_opt_out: true });
    expect(db.callsTo("user_settings", "upsert")).toHaveLength(0);
  });

  it("write errors become INTERNAL_ERROR", async () => {
    db.queue("profiles:update", { data: null, error: { message: "x" } });
    await expect(upsertUserSettings("u1", { leaderboardOptOut: true })).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
    await expect(upsertUserSettings("u1", { waterReminder: true })).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
  });
});

const entryRow = (rank: number, userId: string, avatar: string | null) => ({
  rank,
  user_id: userId,
  display_name: `n${rank}`,
  country_code: "TR",
  avatar_url: avatar,
  current_streak: 10 - rank,
  longest_streak: 20,
});

describe("leaderboard", () => {
  it("masks other users' ids and serves avatars through the proxy", async () => {
    db.queue("rpc:get_global_leaderboard", {
      data: [entryRow(1, "a", "https://storage/a.png"), entryRow(2, "me", null), entryRow(3, "c", "/avatars/kai.png")],
      error: null,
    });
    db.queue("rpc:get_user_rank", { data: { rank: 2, current_streak: 8, total_ranked: 30 }, error: null });
    const board = await getGlobalLeaderboard({ limit: 3, offset: 0, viewerId: "me" });
    expect(board.leaderboard.map((e) => [e.userId, e.avatar, e.flagCode])).toEqual([
      ["masked-a", "/api/avatar/a", "tr"],
      ["me", "", "tr"],
      ["masked-c", "/avatars/kai.png", "tr"],
    ]);
    expect(board).toMatchObject({ myRank: 2, myStreak: 8, totalRanked: 30 });
  });

  it("a rank error leaves the viewer unranked; a list error fails", async () => {
    db.queue("rpc:get_user_rank", { data: null, error: { message: "x" } });
    h.snapshot = [];
    expect(await getGlobalLeaderboard({ limit: 3, offset: 0, viewerId: "me" })).toEqual({ leaderboard: [], myRank: null, myStreak: 0, totalRanked: 0 });
    h.snapshot = null;
    db.queue("rpc:get_global_leaderboard", { data: null, error: { message: "x" } });
    await expect(getPublicGlobalLeaderboard({ limit: 5 })).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
  });

  it("the public board masks every id", async () => {
    db.queue("rpc:get_global_leaderboard", { data: [entryRow(1, "a", null)], error: null });
    const board = await getPublicGlobalLeaderboard({ limit: 5 });
    expect(board).toMatchObject({ totalUsers: 1, leaderboard: [{ userId: "masked-a" }] });
  });

  it("country ranking comes from the snapshot or the RPC", async () => {
    h.countrySnapshot = [{ rank: 1, countryCode: "de" }];
    expect(await getCountryLeaderboard({ limit: 5 })).toEqual({ leaderboard: [{ rank: 1, countryCode: "de" }] });
    h.countrySnapshot = null;
    db.queue("rpc:get_country_leaderboard", { data: [{ rank: 1, country_code: null, total_streak: 9, user_count: 3, avg_streak: 3 }], error: null });
    expect((await getPublicCountryLeaderboard({ limit: 5 })).leaderboard[0]).toMatchObject({ countryCode: "xx", totalStreak: 9 });
    db.queue("rpc:get_country_leaderboard", { data: null, error: { message: "x" } });
    db.reset();
    db.queue("rpc:get_country_leaderboard", { data: null, error: { message: "x" } });
    await expect(getCountryLeaderboard({ limit: 5 })).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
  });
});
