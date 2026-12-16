/**
 * Creem webhook → entitlement flow against an in-memory table store.
 * Covers signature verification, first purchase, renewal, scheduled cancel,
 * cancellation, refunds, disputes, replays, stale events and user binding.
 */
import { createHmac } from "crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;
const tables: Record<string, Row[]> = {};
const rpcCalls: Array<{ fn: string; args: Row }> = [];

function table(name: string): Row[] {
  tables[name] ??= [];
  return tables[name];
}

function query(name: string) {
  const filters: Array<(row: Row) => boolean> = [];
  const builder = {
    select: () => builder,
    eq: (column: string, value: unknown) => {
      filters.push((row) => row[column] === value);
      return builder;
    },
    in: (column: string, values: unknown[]) => {
      filters.push((row) => values.includes(row[column]));
      return builder;
    },
    like: (column: string, pattern: string) => {
      const prefix = pattern.replace(/%$/, "");
      filters.push((row) => String(row[column] ?? "").startsWith(prefix));
      return builder;
    },
    is: (column: string, value: unknown) => {
      filters.push((row) => (row[column] ?? null) === value);
      return builder;
    },
    limit: async (n: number) => ({ data: table(name).filter((r) => filters.every((f) => f(r))).slice(0, n), error: null }),
    maybeSingle: async () => ({ data: table(name).find((r) => filters.every((f) => f(r))) ?? null, error: null }),
  };
  return builder;
}

function mutation(name: string, apply: (rows: Row[]) => void) {
  const filters: Array<(row: Row) => boolean> = [];
  const run = () => {
    apply(table(name).filter((r) => filters.every((f) => f(r))));
    return { error: null };
  };
  const builder = {
    eq: (column: string, value: unknown) => {
      filters.push((row) => row[column] === value);
      return builder;
    },
    is: (column: string, value: unknown) => {
      filters.push((row) => (row[column] ?? null) === value);
      return builder;
    },
    then: (resolve: (v: { error: null }) => void) => resolve(run()),
  };
  return builder;
}

const KEYS: Record<string, string> = {
  billing_events: "provider_event_id",
  creem_customers: "customer_id",
  creem_subscriptions: "subscription_id",
};

vi.mock("@/lib/supabase/admin", () => ({
  createAdminSupabaseClient: () => ({
    from: (name: string) => ({
      select: () => query(name),
      insert: async (row: Row) => {
        const key = KEYS[name];
        if (key && table(name).some((r) => r[key] === row[key])) {
          return { error: { code: "23505", message: "duplicate" } };
        }
        table(name).push({ created_at: new Date().toISOString(), ...row });
        return { error: null };
      },
      upsert: async (row: Row) => {
        const key = KEYS[name];
        const existing = table(name).find((r) => r[key] === row[key]);
        if (existing) Object.assign(existing, row);
        else table(name).push({ ...row });
        return { error: null };
      },
      update: (patch: Row) => mutation(name, (rows) => rows.forEach((r) => Object.assign(r, patch))),
      delete: () =>
        mutation(name, (rows) => {
          tables[name] = table(name).filter((r) => !rows.includes(r));
        }),
    }),
    rpc: async (fn: string, args: Row) => {
      rpcCalls.push({ fn, args });
      const profile = table("profiles").find((p) => p.id === args.p_user_id);
      if (profile) Object.assign(profile, { tier: args.p_tier, tier_expires_at: args.p_expires_at });
      return { error: null };
    },
  }),
}));

vi.mock("@/lib/events/product", () => ({
  emitProductEvent: vi.fn(),
  productEventIdempotencyKey: (parts: string[]) => parts.join(":"),
  hashReferralCampaignId: (v: string) => v,
}));

import {
  creemRefundIsFull,
  handleCreemEvent,
  verifyAndParseCreemWebhook,
  verifyCreemSignature,
} from "@/lib/services/creem-billing.service";

const SECRET = "whsec_test_secret";
const USER = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const PRODUCT_PRO_MONTHLY = "prod_pro_monthly";
const PERIOD_END = "2026-12-29T10:00:00.000Z";

function sign(body: string, secret = SECRET): string {
  return createHmac("sha256", secret).update(body).digest("hex");
}

function subscription(status: string, extra: Row = {}): Row {
  return {
    id: "sub_1",
    object: "subscription",
    status,
    product: { id: PRODUCT_PRO_MONTHLY, billing_period: "every-month" },
    customer: { id: "cust_1", email: "buyer@example.com" },
    current_period_end_date: PERIOD_END,
    canceled_at: null,
    metadata: { user_id: USER },
    ...extra,
  };
}

let seq = 0;
function event(eventType: string, object: Row, createdAtMs = Date.UTC(2026, 10, 29, 10, 0, seq++)) {
  const body = JSON.stringify({ id: `evt_${eventType}_${seq}`, eventType, created_at: createdAtMs, object });
  return verifyAndParseCreemWebhook(body, sign(body));
}

beforeEach(() => {
  for (const key of Object.keys(tables)) delete tables[key];
  rpcCalls.length = 0;
  table("profiles").push({ id: USER, tier: null }, { id: OTHER, tier: null });
  vi.stubEnv("CREEM_WEBHOOK_SECRET", SECRET);
  vi.stubEnv("CREEM_PRODUCT_PRO", PRODUCT_PRO_MONTHLY);
});

describe("Creem webhook signature", () => {
  it("accepts the hex HMAC-SHA256 of the raw body and rejects anything else", () => {
    const body = '{"id":"evt_1"}';
    expect(verifyCreemSignature(body, sign(body), SECRET)).toBe(true);
    expect(verifyCreemSignature(body, sign(body).toUpperCase(), SECRET)).toBe(true);
    expect(verifyCreemSignature(`${body} `, sign(body), SECRET)).toBe(false);
    expect(verifyCreemSignature(body, sign(body, "other"), SECRET)).toBe(false);
    expect(verifyCreemSignature(body, "abc", SECRET)).toBe(false);
    expect(verifyCreemSignature(body, null, SECRET)).toBe(false);
    expect(verifyCreemSignature(body, sign(body, ""), "")).toBe(false);
  });

  it("refuses to parse without a configured secret or with a bad signature", () => {
    const body = JSON.stringify({ id: "evt_x", eventType: "subscription.paid", object: {} });
    vi.stubEnv("CREEM_WEBHOOK_SECRET", "");
    expect(() => verifyAndParseCreemWebhook(body, sign(body))).toThrow("webhook_not_configured");
    vi.stubEnv("CREEM_WEBHOOK_SECRET", SECRET);
    expect(() => verifyAndParseCreemWebhook(body, sign(body, "wrong"))).toThrow("invalid_signature");
  });
});

describe("Creem webhook entitlement", () => {
  it("grants the plan on checkout.completed and binds the customer to the user", async () => {
    const result = await handleCreemEvent(
      event("checkout.completed", {
        id: "ch_1",
        object: "checkout",
        customer: { id: "cust_1", email: "buyer@example.com" },
        subscription: subscription("active"),
        metadata: { user_id: USER },
      }),
    );
    expect(result).toEqual({ ok: true });
    expect(rpcCalls).toEqual([
      {
        fn: "apply_subscription",
        args: { p_user_id: USER, p_tier: "pro", p_billing_cycle: "monthly", p_expires_at: PERIOD_END },
      },
    ]);
    expect(table("creem_customers")[0]).toMatchObject({ customer_id: "cust_1", user_id: USER });
    expect(table("creem_subscriptions")[0]).toMatchObject({ subscription_id: "sub_1", status: "active", user_id: USER });
  });

  it("ignores a replayed event id", async () => {
    const e = event("subscription.paid", subscription("active"));
    await handleCreemEvent(e);
    const replay = await handleCreemEvent(e);
    expect(replay).toEqual({ ok: true, skipped: true });
    expect(rpcCalls).toHaveLength(1);
  });

  it("keeps access through scheduled_cancel and revokes on canceled", async () => {
    await handleCreemEvent(event("subscription.active", subscription("active")));
    await handleCreemEvent(event("subscription.scheduled_cancel", subscription("scheduled_cancel")));
    expect(table("profiles").find((p) => p.id === USER)?.tier).toBe("pro");
    const row = table("profiles").find((p) => p.id === USER) as Record<string, unknown>;
    row.tier_started_at = "2026-11-01T00:00:00.000Z";

    await handleCreemEvent(event("subscription.canceled", subscription("canceled")));
    const after = table("profiles").find((p) => p.id === USER) as Record<string, unknown>;
    expect(after.tier).toBeNull();
    expect(after.tier_expires_at).toBeNull();
    // Kept on purpose: the app reads it as "paid once" and signs the member out.
    expect(after.tier_started_at).toBe("2026-11-01T00:00:00.000Z");
  });

  it("does not let an older event undo a newer state", async () => {
    await handleCreemEvent(event("subscription.canceled", subscription("canceled"), Date.UTC(2026, 10, 29, 12)));
    const stale = await handleCreemEvent(event("subscription.active", subscription("active"), Date.UTC(2026, 10, 29, 11)));
    expect(stale).toEqual({ ok: true });
    expect(rpcCalls).toHaveLength(0);
    expect(table("creem_subscriptions")[0]?.status).toBe("canceled");
  });

  it("revokes on a full refund and on a dispute, not on a partial refund", async () => {
    await handleCreemEvent(event("subscription.active", subscription("active")));
    await handleCreemEvent(
      event("refund.created", {
        id: "ref_1",
        object: "refund",
        refund_amount: 300,
        transaction: { amount_paid: 1000 },
        subscription: "sub_1",
        customer: "cust_1",
      }),
    );
    expect(table("profiles").find((p) => p.id === USER)?.tier).toBe("pro");

    await handleCreemEvent(
      event("dispute.created", { id: "disp_1", object: "dispute", subscription: "sub_1", customer: "cust_1" }),
    );
    expect(table("profiles").find((p) => p.id === USER)?.tier).toBeNull();
    expect(table("creem_subscriptions")[0]?.status).toBe("disputed");
  });

  it("classifies refunds", () => {
    expect(creemRefundIsFull({ refund_amount: 1000, transaction: { amount_paid: 1000 } })).toBe(true);
    expect(creemRefundIsFull({ refund_amount: 500, transaction: { amount_paid: 1000 } })).toBe(false);
    expect(creemRefundIsFull({ refund_amount: 0 })).toBe(false);
    expect(creemRefundIsFull({ refund_amount: 700 })).toBe(true);
  });

  it("asks Creem to retry when the product is unknown and leaves no claim behind", async () => {
    const result = await handleCreemEvent(
      event("subscription.active", subscription("active", { product: { id: "prod_unknown" } })),
    );
    expect(result).toEqual({ ok: false, reason: "unknown_product", retryable: true });
    expect(rpcCalls).toHaveLength(0);
    expect(table("billing_events")).toHaveLength(0);
  });

  it("K-039: a new subscription goes to the signed-in buyer even if the Creem customer is another account's", async () => {
    // OTHER typed USER's email at Creem checkout, so Creem reused USER's customer.
    table("creem_customers").push({ customer_id: "cust_1", user_id: USER, email: "buyer@example.com" });
    await handleCreemEvent(event("subscription.paid", subscription("active", { metadata: { user_id: OTHER } })));
    expect(rpcCalls[0]?.args.p_user_id).toBe(OTHER);
    expect(table("creem_subscriptions")[0]).toMatchObject({ subscription_id: "sub_1", user_id: OTHER });
    // The customer row is never moved between accounts.
    expect(table("creem_customers")[0]?.user_id).toBe(USER);
  });

  it("an existing subscription stays with its user whatever later metadata says", async () => {
    await handleCreemEvent(event("subscription.active", subscription("active")));
    await handleCreemEvent(event("subscription.paid", subscription("active", { metadata: { user_id: OTHER } })));
    expect(rpcCalls.map((c) => c.args.p_user_id)).toEqual([USER, USER]);
  });

  it("K-037: after a full refund a non-payment update does not restore access", async () => {
    await handleCreemEvent(event("subscription.active", subscription("active")));
    await handleCreemEvent(
      event("refund.created", {
        id: "ref_full",
        object: "refund",
        refund_amount: 1000,
        transaction: { amount_paid: 1000 },
        subscription: "sub_1",
        customer: "cust_1",
      }),
    );
    expect(table("profiles").find((p) => p.id === USER)?.tier).toBeNull();

    await handleCreemEvent(event("subscription.update", subscription("active")));
    await handleCreemEvent(event("subscription.active", subscription("active")));
    expect(table("profiles").find((p) => p.id === USER)?.tier).toBeNull();
    expect(table("creem_subscriptions")[0]?.status).toBe("refunded");

    // A real new payment does restore it.
    await handleCreemEvent(event("subscription.paid", subscription("active")));
    expect(table("profiles").find((p) => p.id === USER)?.tier).toBe("pro");
    expect(table("creem_subscriptions")[0]?.status).toBe("active");
  });

  it("asks Creem to retry when no user can be resolved", async () => {
    const result = await handleCreemEvent(
      event("subscription.active", subscription("active", { metadata: {} })),
    );
    expect(result).toEqual({ ok: false, reason: "user_not_found", retryable: true });
  });
});

describe("Creem lifetime Premium (one-time order)", () => {
  const LIFETIME = "prod_lifetime";
  const tierOf = (id: string) => table("profiles").find((p) => p.id === id);

  function lifetimeCheckout(orderStatus = "paid", product = LIFETIME): Row {
    return {
      id: "ch_life",
      object: "checkout",
      customer: { id: "cust_1", email: "buyer@example.com" },
      product: { id: product },
      order: { id: "ord_1", status: orderStatus, product },
      metadata: { user_id: USER },
    };
  }

  function orderRefund(full = true): Row {
    return {
      id: "ref_life",
      object: "refund",
      refund_amount: full ? 340000 : 1000,
      transaction: { amount_paid: 340000 },
      order: "ord_1",
      customer: "cust_1",
    };
  }

  beforeEach(() => vi.stubEnv("CREEM_PRODUCT_ONE_TIME", LIFETIME));

  it("grants premium_max with no expiry on a paid one-time checkout", async () => {
    expect(await handleCreemEvent(event("checkout.completed", lifetimeCheckout()))).toEqual({ ok: true });
    expect(tierOf(USER)).toMatchObject({ tier: "premium_max", tier_expires_at: null });
    expect(table("creem_subscriptions")[0]).toMatchObject({
      subscription_id: "lifetime:ord_1",
      status: "active",
      user_id: USER,
      current_period_end: null,
    });
  });

  it("grants nothing for an unpaid order or another one-time product", async () => {
    await handleCreemEvent(event("checkout.completed", lifetimeCheckout("pending")));
    await handleCreemEvent(event("checkout.completed", lifetimeCheckout("paid", "prod_other")));
    expect(rpcCalls).toHaveLength(0);
    expect(table("creem_subscriptions")).toHaveLength(0);
  });

  it("keeps lifetime when a regular subscription renews or ends", async () => {
    await handleCreemEvent(event("checkout.completed", lifetimeCheckout()));
    await handleCreemEvent(event("subscription.paid", subscription("active")));
    expect(tierOf(USER)).toMatchObject({ tier: "premium_max", tier_expires_at: null });
    await handleCreemEvent(event("subscription.expired", subscription("expired")));
    expect(tierOf(USER)).toMatchObject({ tier: "premium_max", tier_expires_at: null });
  });

  it("a full refund revokes lifetime; a partial one does not", async () => {
    await handleCreemEvent(event("checkout.completed", lifetimeCheckout()));
    await handleCreemEvent(event("refund.created", orderRefund(false)));
    expect(tierOf(USER)?.tier).toBe("premium_max");
    await handleCreemEvent(event("refund.created", orderRefund(true)));
    expect(tierOf(USER)?.tier).toBeNull();
    expect(table("creem_subscriptions")[0]?.status).toBe("refunded");
  });

  it("after a lifetime refund a live subscription keeps its own plan", async () => {
    await handleCreemEvent(event("subscription.paid", subscription("active")));
    await handleCreemEvent(event("checkout.completed", lifetimeCheckout()));
    expect(tierOf(USER)?.tier).toBe("premium_max");
    await handleCreemEvent(event("dispute.created", { ...orderRefund(), id: "dsp_1", object: "dispute" }));
    expect(tierOf(USER)).toMatchObject({ tier: "pro", tier_expires_at: PERIOD_END });
  });
});

describe("Creem paid trial (one-time order)", () => {
  const TRIAL = "prod_trial";
  const tierOf = (id: string) => table("profiles").find((p) => p.id === id);

  function trialCheckout(orderStatus = "paid"): Row {
    return {
      id: "ch_trial",
      object: "checkout",
      customer: { id: "cust_1", email: "buyer@example.com" },
      product: { id: TRIAL },
      order: { id: "ord_t", status: orderStatus, product: TRIAL },
      metadata: { user_id: USER },
    };
  }

  beforeEach(() => vi.stubEnv("CREEM_PRODUCT_TRIAL", TRIAL));

  it("grants the trial tier for seven days and records the order", async () => {
    expect(await handleCreemEvent(event("checkout.completed", trialCheckout()))).toEqual({ ok: true });
    const profile = tierOf(USER);
    expect(profile?.tier).toBe("trial");
    const ends = Date.parse(String(profile?.tier_expires_at));
    expect(ends - Date.now()).toBeGreaterThan(6.9 * 24 * 3600_000);
    expect(ends - Date.now()).toBeLessThan(7.1 * 24 * 3600_000);
    expect(table("creem_subscriptions")[0]).toMatchObject({ subscription_id: "trial:ord_t", status: "trial" });
  });

  it("grants nothing for an unpaid trial order", async () => {
    await handleCreemEvent(event("checkout.completed", trialCheckout("pending")));
    expect(tierOf(USER)?.tier ?? null).toBeNull();
  });

  it("a full refund ends the trial", async () => {
    await handleCreemEvent(event("checkout.completed", trialCheckout()));
    await handleCreemEvent(
      event("refund.created", {
        id: "ref_t",
        object: "refund",
        refund_amount: 199,
        transaction: { amount_paid: 199 },
        order: "ord_t",
        customer: "cust_1",
      }),
    );
    expect(tierOf(USER)?.tier ?? null).toBeNull();
    expect(table("creem_subscriptions")[0]?.status).toBe("refunded");
  });
});
