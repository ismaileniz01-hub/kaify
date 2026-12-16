/**
 * K-120: gems for real money. Pins the pack catalog, the RevenueCat webhook
 * auth, how events turn into credits, and the webhook route's status codes
 * (2xx = done, 503 = retry, 4xx = give up).
 */
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabaseClient: () => ({ rpc }) }));
vi.mock("@/lib/cache/invalidate", () => ({ invalidateSessionSliceCaches: vi.fn(async () => undefined) }));

const { GEM_PACKS, packByProductId, packBonusPercent, formatUsd } = await import("@/lib/billing/gem-packs");
const svc = await import("@/lib/services/gem-purchase.service");
const { POST } = await import("@/app/api/webhooks/revenuecat/route");

const USER = "3f0b6c1e-8a2d-4c5b-9e7f-1a2b3c4d5e6f";

beforeEach(() => rpc.mockReset());
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("gem pack catalog", () => {
  it("has the four agreed packs, cheapest first", () => {
    expect(GEM_PACKS.map((p) => [p.gems, p.usd])).toEqual([
      [300, 1.99],
      [1000, 4.99],
      [2200, 9.99],
      [6000, 24.99],
    ]);
    expect(new Set(GEM_PACKS.map((p) => p.productId)).size).toBe(4);
  });

  it("finds packs by store product id, also with a Play base-plan suffix", () => {
    expect(packByProductId("kaify_gems_1000")?.gems).toBe(1000);
    expect(packByProductId("kaify_gems_2200:base")?.gems).toBe(2200);
    expect(packByProductId("nope")).toBeNull();
    expect(packByProductId(undefined)).toBeNull();
  });

  it("shows more gems per dollar the bigger the pack", () => {
    const bonus = GEM_PACKS.map(packBonusPercent);
    expect(bonus[0]).toBe(0);
    expect(bonus).toEqual([...bonus].sort((a, b) => a - b));
    expect(formatUsd(24.99)).toBe("$24.99");
  });
});

describe("RevenueCat webhook auth", () => {
  it("accepts the shared secret, with or without Bearer", () => {
    expect(svc.webhookAuthorized("s3cret", "s3cret")).toBe(true);
    expect(svc.webhookAuthorized("Bearer s3cret", "s3cret")).toBe(true);
  });
  it("refuses a wrong, missing or unconfigured secret", () => {
    expect(svc.webhookAuthorized("nope", "s3cret")).toBe(false);
    expect(svc.webhookAuthorized(null, "s3cret")).toBe(false);
    expect(svc.webhookAuthorized("s3cret", undefined)).toBe(false);
  });
});

describe("handleRevenueCatEvent", () => {
  const purchase = {
    type: "NON_RENEWING_PURCHASE",
    app_user_id: USER,
    product_id: "kaify_gems_2200",
    transaction_id: "GPA.1234",
    store: "PLAY_STORE",
    environment: "PRODUCTION",
    price: 9.99,
    currency: "USD",
  };

  it("credits the catalog amount for a gem pack, keyed on the store transaction", async () => {
    rpc.mockResolvedValue({ data: { applied: true, gem_balance: 3200 }, error: null });
    await expect(svc.handleRevenueCatEvent(purchase)).resolves.toEqual({ ok: true, handled: "credited" });
    expect(rpc).toHaveBeenCalledWith(
      "credit_gem_purchase",
      expect.objectContaining({
        p_user_id: USER,
        p_store: "play_store",
        p_transaction_id: "GPA.1234",
        p_gems: 2200,
        p_environment: "production",
        p_source: "webhook",
      }),
    );
  });

  it("reports a repeated delivery as a duplicate", async () => {
    rpc.mockResolvedValue({ data: { applied: false, gem_balance: 3200 }, error: null });
    await expect(svc.handleRevenueCatEvent(purchase)).resolves.toEqual({ ok: true, handled: "duplicate" });
  });

  it("ignores unknown products and anonymous RevenueCat ids", async () => {
    await expect(svc.handleRevenueCatEvent({ ...purchase, product_id: "other" })).resolves.toEqual({
      ok: true,
      handled: "ignored",
    });
    await expect(
      svc.handleRevenueCatEvent({ ...purchase, app_user_id: "$RCAnonymousID:abc", original_app_user_id: undefined }),
    ).resolves.toEqual({ ok: true, handled: "ignored" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("marks a refunded pack without crediting", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    await expect(svc.handleRevenueCatEvent({ ...purchase, type: "CANCELLATION" })).resolves.toEqual({
      ok: true,
      handled: "refunded",
    });
    expect(rpc).toHaveBeenCalledWith("mark_gem_purchase_refunded", { p_store: "play_store", p_transaction_id: "GPA.1234" });
  });

  it("credits one Freezie for the $0.99 product and marks its refund", async () => {
    rpc.mockResolvedValue({ data: { applied: true, freezie_balance: 3 }, error: null });
    const freezie = { ...purchase, product_id: "kaify_freezie_1" };
    await expect(svc.handleRevenueCatEvent(freezie)).resolves.toEqual({ ok: true, handled: "credited" });
    expect(rpc).toHaveBeenCalledWith(
      "credit_freezie_purchase",
      expect.objectContaining({ p_user_id: USER, p_transaction_id: "GPA.1234", p_freezies: 1, p_source: "webhook" }),
    );
    rpc.mockReset();
    rpc.mockResolvedValue({ data: true, error: null });
    await svc.handleRevenueCatEvent({ ...freezie, type: "CANCELLATION" });
    expect(rpc).toHaveBeenCalledWith("mark_freezie_purchase_refunded", {
      p_store: "play_store",
      p_transaction_id: "GPA.1234",
    });
  });

  it("treats sandbox purchases as sandbox", async () => {
    rpc.mockResolvedValue({ data: { applied: true, gem_balance: 300 }, error: null });
    await svc.handleRevenueCatEvent({ ...purchase, store: "APP_STORE", environment: "SANDBOX" });
    expect(rpc).toHaveBeenCalledWith(
      "credit_gem_purchase",
      expect.objectContaining({ p_store: "app_store", p_environment: "sandbox" }),
    );
  });
});

describe("syncGemPurchases", () => {
  it("credits every gem pack RevenueCat lists and skips other products", async () => {
    vi.stubEnv("REVENUECAT_SECRET_API_KEY", "sk_test_x");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          subscriber: {
            non_subscriptions: {
              kaify_gems_300: [{ id: "rc1", store_transaction_id: "t1", store: "app_store", is_sandbox: true }],
              something_else: [{ id: "rc2", store_transaction_id: "t2", store: "app_store" }],
            },
          },
        }),
      ),
    );
    rpc.mockResolvedValue({ data: { applied: true, gem_balance: 1540 }, error: null });
    await expect(svc.syncGemPurchases(USER)).resolves.toEqual({ credited: 1, gemBalance: 1540, freezieBalance: null });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith(
      "credit_gem_purchase",
      expect.objectContaining({ p_transaction_id: "t1", p_gems: 300, p_source: "sync", p_environment: "sandbox" }),
    );
  });

  it("refuses to run without the secret key", async () => {
    vi.stubEnv("REVENUECAT_SECRET_API_KEY", "");
    await expect(svc.syncGemPurchases(USER)).rejects.toThrow("revenuecat_not_configured");
  });
});

describe("POST /api/webhooks/revenuecat", () => {
  function hook(body: string, auth: string | null): NextRequest {
    const headers = new Headers({ "content-type": "application/json" });
    if (auth !== null) headers.set("authorization", auth);
    return new NextRequest("https://kaifyai.org/api/webhooks/revenuecat", { method: "POST", body, headers });
  }

  it("answers 503 when the webhook secret is not configured", async () => {
    vi.stubEnv("REVENUECAT_WEBHOOK_AUTH", "");
    expect((await POST(hook("{}", "x"))).status).toBe(503);
  });

  it("answers 401 to a wrong secret and 400 to junk", async () => {
    vi.stubEnv("REVENUECAT_WEBHOOK_AUTH", "s3cret");
    expect((await POST(hook("{}", "nope"))).status).toBe(401);
    expect((await POST(hook("not json", "s3cret"))).status).toBe(400);
    expect((await POST(hook("{}", "s3cret"))).status).toBe(400);
  });

  it("acknowledges a test event", async () => {
    vi.stubEnv("REVENUECAT_WEBHOOK_AUTH", "s3cret");
    const res = await POST(hook(JSON.stringify({ event: { type: "TEST" } }), "Bearer s3cret"));
    expect(res.status).toBe(200);
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("freezies for gems (K-121)", () => {
  it("the market shows the same offers and limit the database charges", async () => {
    const { readFileSync } = await import("node:fs");
    const { FREEZIE_OFFERS, FREEZIE_MAX_HELD } = await import("@/components/market/store/FreezieShelf");
    const sql = readFileSync("supabase/migrations/20261212130000_k121_buy_freezies_with_gems.sql", "utf8");
    for (const offer of FREEZIE_OFFERS) {
      expect(sql).toContain(`when '${offer.id}' then v_count := ${offer.count}; v_price := ${offer.price};`);
    }
    expect(sql).toContain(`c_max_held   constant integer := ${FREEZIE_MAX_HELD};`);
  });

  it("a bundle is cheaper per freezie than buying one at a time", async () => {
    const { FREEZIE_OFFERS } = await import("@/components/market/store/FreezieShelf");
    const [single, triple] = FREEZIE_OFFERS;
    expect(triple.price / triple.count).toBeLessThan(single.price / single.count);
  });
});
