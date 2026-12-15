import { afterEach, describe, expect, it, vi } from "vitest";

const from = vi.fn();
const cacheGet = vi.fn();
const cacheSet = vi.fn();
const enterDegradedMode = vi.fn();
const getCronCostSnapshot = vi.fn();

vi.mock("@/lib/supabase/admin", () => ({
  createAdminSupabaseClient: () => ({ from }),
}));
vi.mock("@/lib/cache", () => ({
  cacheGet: (...args: unknown[]) => cacheGet(...args),
  cacheSet: (...args: unknown[]) => cacheSet(...args),
}));
vi.mock("@/lib/resilience/degraded-mode", () => ({
  enterDegradedMode: (...args: unknown[]) => enterDegradedMode(...args),
}));
vi.mock("@/lib/services/cost-cron.service", () => ({
  getCronCostSnapshot: (...args: unknown[]) => getCronCostSnapshot(...args),
}));

import {
  assertPlatformDailyAiBudget,
  platformDailyUsdHardCap,
} from "@/lib/ai/daily-cost-cap";

afterEach(() => {
  vi.clearAllMocks();
  delete process.env.AI_COST_PLATFORM_DAILY_USD_CAP;
  delete process.env.AI_COST_PLATFORM_PRESSURE_RATIO;
});

describe("daily-cost-cap", () => {
  it("platformDailyUsdHardCap defaults to 75", () => {
    expect(platformDailyUsdHardCap()).toBe(75);
  });

  it("platform hard cap enters degraded mode and blocks AI", async () => {
    process.env.AI_COST_PLATFORM_DAILY_USD_CAP = "10";
    cacheGet.mockResolvedValue(null);
    from.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { estimated_usd_micro: 12_000_000, total_tokens: 1_000_000 },
        error: null,
      }),
    });

    await expect(assertPlatformDailyAiBudget()).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
    });
    expect(enterDegradedMode).toHaveBeenCalled();
  });

  it("platform cap disabled with 0", async () => {
    process.env.AI_COST_PLATFORM_DAILY_USD_CAP = "0";
    await expect(assertPlatformDailyAiBudget()).resolves.toBeUndefined();
    expect(getCronCostSnapshot).not.toHaveBeenCalled();
  });
});
