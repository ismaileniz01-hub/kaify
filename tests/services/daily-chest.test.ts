/**
 * The daily chest: one claim per UTC day, a claimed day returns the same
 * reward and reel, and a duplicate RPC (double tap) reads the stored claim.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase, filterValue } from "../helpers/fake-supabase";

const db = createFakeSupabase();
vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabaseClient: () => db.client }));
vi.mock("@/lib/supabase/server", () => ({ createServerSupabaseClient: async () => db.client }));
vi.mock("@/lib/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("@/lib/cache/invalidate", () => ({ invalidateSessionSliceCaches: async () => undefined }));

import { claimDailyChest, getDailyChestStatus } from "@/lib/services/daily-chest.service";
import {
  buildLoopingReel,
  CHEST_REEL_CYCLE,
  rarityCardStyles,
  revealSoundForRarity,
  rollChestReward,
} from "@/lib/chest-rewards";

const today = () => new Date().toISOString().slice(0, 10);

describe("daily chest", () => {
  beforeEach(() => db.reset());

  it("can be claimed when there is no claim row today", async () => {
    expect(await getDailyChestStatus("u1")).toEqual({ canClaim: true, nextClaimAt: null, utcDate: today() });
    const [read] = db.callsTo("daily_chest_claims");
    expect(filterValue(read, "eq", "utc_date")).toBe(today());
  });

  it("after a claim, the next claim is at UTC midnight", async () => {
    db.queue("daily_chest_claims:select", { data: { reward_kind: "gems", reward_amount: 5, reward_rarity: "common" }, error: null });
    const status = await getDailyChestStatus("u1");
    expect(status.canClaim).toBe(false);
    expect(status.nextClaimAt).toMatch(/T00:00:00\.000Z$/);
  });

  it("a new claim applies the reward once and stores the reel", async () => {
    db.queue("rpc:apply_daily_chest_reward", { data: { applied: true, gem_balance: 42, freezie_balance: 1 }, error: null });
    const claim = await claimDailyChest("u1");
    expect(claim).toMatchObject({ gemBalance: 42, freezieBalance: 1, alreadyClaimed: false });
    expect(claim.reel[claim.winningIndex]).toEqual(claim.reward);
    const [rpc] = db.callsTo("apply_daily_chest_reward", "rpc");
    expect(rpc.payload).toMatchObject({ p_user_id: "u1", p_idempotency_key: `daily_chest:u1:${today()}` });
    const [save] = db.callsTo("daily_chest_claims", "update");
    expect(save.payload).toMatchObject({ reel_state: { reward: claim.reward, winningIndex: claim.winningIndex } });
  });

  it("claiming again the same day returns the stored reward and reel", async () => {
    const reward = CHEST_REEL_CYCLE[3];
    const stored = buildLoopingReel(reward);
    db.queue(
      "daily_chest_claims:select",
      { data: { reward_kind: "gems", reward_amount: 20, reward_rarity: "epic" }, error: null },
      { data: { reel_state: { reward, reel: stored.reel, winningIndex: stored.stopIndex } }, error: null },
      { data: { freezie_balance: 2 }, error: null },
    );
    db.queue("user_kai_state:select", { data: { gem_balance: 7, gem_total_earned: 9, gem_total_spent: 2 }, error: null });
    db.queue("user_gem_balances:select", { data: { balance: 7, total_earned: 9, total_spent: 2 }, error: null });
    db.queue("user_streaks:select", { data: { freezie_balance: 2 }, error: null });
    const claim = await claimDailyChest("u1");
    expect(claim).toMatchObject({ reward, winningIndex: stored.stopIndex, gemBalance: 7, freezieBalance: 2, alreadyClaimed: true });
    expect(db.callsTo("apply_daily_chest_reward", "rpc")).toHaveLength(0);
  });

  it("a duplicate RPC result reads the reward that was stored first", async () => {
    db.queue("rpc:apply_daily_chest_reward", { data: { duplicate: true, gem_balance: 5, freezie_balance: 0 }, error: null });
    db.queue(
      "daily_chest_claims:select",
      { data: null, error: null },
      { data: { reward_kind: "freezie", reward_amount: 1, reward_rarity: null }, error: null },
      { data: null, error: null },
    );
    const claim = await claimDailyChest("u1");
    expect(claim).toMatchObject({ reward: CHEST_REEL_CYCLE[6], alreadyClaimed: true, gemBalance: 5 });
  });

  it("an empty RPC result is an error", async () => {
    db.queue("rpc:apply_daily_chest_reward", { data: null, error: null });
    await expect(claimDailyChest("u1")).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
  });

  it("an RPC error is mapped", async () => {
    db.queue("rpc:apply_daily_chest_reward", { data: null, error: { code: "P0001", message: "already claimed" } });
    await expect(claimDailyChest("u1")).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("chest rewards", () => {
  it("rolls only rewards from the pool", () => {
    for (let i = 0; i < 200; i += 1) {
      const reward = rollChestReward();
      expect(CHEST_REEL_CYCLE).toContainEqual(reward);
    }
  });

  it("the reel loops the cycle and puts the winner at the stop index", () => {
    const { reel, stopIndex } = buildLoopingReel(CHEST_REEL_CYCLE[6], { cycles: 2, stopIndex: 3 });
    expect(reel).toHaveLength(14);
    expect(stopIndex).toBe(3);
    expect(reel[3]).toEqual(CHEST_REEL_CYCLE[6]);
    expect(reel[7]).toEqual(CHEST_REEL_CYCLE[0]);
  });

  it("each rarity has its own card style and reveal sound", () => {
    const rarities = ["legendary", "epic", "ultra_rare", "rare", "common"] as const;
    expect(new Set(rarities.map((r) => rarityCardStyles(r).card)).size).toBe(5);
    expect(rarities.map(revealSoundForRarity)).toEqual([
      "chestRevealLegendary",
      "chestRevealEpic",
      "chestRevealUltraRare",
      "chestRevealRare",
      "chestRevealCommon",
    ]);
  });
});
