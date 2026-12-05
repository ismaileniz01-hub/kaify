import { afterEach, describe, expect, it, vi } from "vitest";
import {
  creemProductInfo,
  getCreemApiBase,
  getCreemProductId,
} from "@/lib/billing/creem-config";

afterEach(() => vi.unstubAllEnvs());

describe("Creem configuration", () => {
  it("uses the test API for test keys unless CREEM_ENV says otherwise", () => {
    vi.stubEnv("CREEM_API_KEY", "creem_test_abc");
    vi.stubEnv("CREEM_ENV", "");
    expect(getCreemApiBase()).toBe("https://test-api.creem.io/v1");
    vi.stubEnv("CREEM_ENV", "live");
    expect(getCreemApiBase()).toBe("https://api.creem.io/v1");
    vi.stubEnv("CREEM_API_KEY", "creem_live_abc");
    vi.stubEnv("CREEM_ENV", "");
    expect(getCreemApiBase()).toBe("https://api.creem.io/v1");
  });

  it("maps configured products to tier and cycle, and nothing else", () => {
    vi.stubEnv("CREEM_PRODUCT_ESSENTIAL", "prod_e_m");
    vi.stubEnv("CREEM_PRODUCT_PREMIUM_MAX_YEARLY", "prod_p_y");
    expect(getCreemProductId("essential", "monthly")).toBe("prod_e_m");
    expect(getCreemProductId("pro", "monthly")).toBeUndefined();
    expect(creemProductInfo("prod_e_m")).toEqual({ tier: "essential", cycle: "monthly" });
    expect(creemProductInfo("prod_p_y")).toEqual({ tier: "premium_max", cycle: "yearly" });
    expect(creemProductInfo("prod_unknown")).toBeUndefined();
    expect(creemProductInfo(undefined)).toBeUndefined();
  });
});
