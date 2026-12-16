import { timingSafeEqual } from "node:crypto";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { mapRpcError } from "@/lib/supabase/rpc-errors";
import { invalidateSessionSliceCaches } from "@/lib/cache/invalidate";
import { logger } from "@/lib/logger";
import { FREEZIE_PRODUCT, isFreezieProduct, packByProductId } from "@/lib/billing/gem-packs";

/**
 * Gem packs bought in the App Store / Google Play through RevenueCat.
 *
 * Two paths credit a purchase, both idempotent on the store transaction id:
 *  - RevenueCat's webhook (NON_RENEWING_PURCHASE), for purchases made while
 *    the app was closed or offline;
 *  - a sync the app calls right after a purchase, which reads the customer's
 *    purchases from RevenueCat's REST API so gems appear without waiting.
 * The gem amount always comes from our catalog, never from the client.
 */

const REVENUECAT_API = "https://api.revenuecat.com/v1";
const TIMEOUT_MS = 10_000;
/** Crediting gems runs service-role-only RPCs (credit_gem_purchase, mark_gem_purchase_refunded). */
function admin() {
  return createAdminSupabaseClient();
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type GemStore = "app_store" | "play_store" | "test_store" | "other";

export function storeFromRevenueCat(store: string | null | undefined): GemStore {
  switch ((store ?? "").toUpperCase()) {
    case "APP_STORE":
    case "MAC_APP_STORE":
      return "app_store";
    case "PLAY_STORE":
      return "play_store";
    case "TEST_STORE":
      return "test_store";
    default:
      return "other";
  }
}

export function webhookAuthorized(header: string | null, secret: string | undefined): boolean {
  if (!secret || !header) return false;
  const given = header.replace(/^Bearer\s+/i, "").trim();
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export type CreditInput = {
  userId: string;
  store: GemStore;
  transactionId: string;
  productId: string;
  sandbox: boolean;
  price?: number | null;
  currency?: string | null;
  source: "webhook" | "sync";
};

export type CreditResult =
  | { applied: boolean; gemBalance: number }
  | { skipped: "unknown_product" | "bad_user" };

export async function creditGemPurchase(input: CreditInput): Promise<CreditResult> {
  if (!UUID.test(input.userId)) return { skipped: "bad_user" };
  const pack = packByProductId(input.productId);
  if (!pack) {
    logger.warn("[gem-purchase] unknown product", { productId: input.productId });
    return { skipped: "unknown_product" };
  }
  const { data, error } = await admin().rpc("credit_gem_purchase", {
    p_user_id: input.userId,
    p_store: input.store,
    p_transaction_id: input.transactionId,
    p_product_id: pack.productId,
    p_gems: pack.gems,
    p_environment: input.sandbox ? "sandbox" : "production",
    p_price: input.price ?? null,
    p_currency_code: input.currency ?? null,
    p_source: input.source,
  });
  if (error) mapRpcError(error, "[gem-purchase] credit_gem_purchase");
  const payload = (data ?? {}) as { applied?: boolean; gem_balance?: number };
  if (payload.applied) {
    void invalidateSessionSliceCaches(input.userId).catch(() => undefined);
  }
  return { applied: Boolean(payload.applied), gemBalance: Number(payload.gem_balance ?? 0) };
}

export type FreezieCreditResult = { applied: boolean; freezieBalance: number } | { skipped: "bad_user" };

/** A $0.99 Freezie (FREEZIE_PRODUCT), credited once per store transaction. */
export async function creditFreeziePurchase(input: CreditInput): Promise<FreezieCreditResult> {
  if (!UUID.test(input.userId)) return { skipped: "bad_user" };
  const { data, error } = await admin().rpc("credit_freezie_purchase", {
    p_user_id: input.userId,
    p_store: input.store,
    p_transaction_id: input.transactionId,
    p_product_id: FREEZIE_PRODUCT.productId,
    p_freezies: FREEZIE_PRODUCT.freezies,
    p_environment: input.sandbox ? "sandbox" : "production",
    p_price: input.price ?? null,
    p_currency_code: input.currency ?? null,
    p_source: input.source,
  });
  if (error) mapRpcError(error, "[gem-purchase] credit_freezie_purchase");
  const payload = (data ?? {}) as { applied?: boolean; freezie_balance?: number };
  if (payload.applied) {
    void invalidateSessionSliceCaches(input.userId).catch(() => undefined);
  }
  return { applied: Boolean(payload.applied), freezieBalance: Number(payload.freezie_balance ?? 0) };
}

/* ------------------------------------------------------------------ webhook */

export type RevenueCatEvent = {
  type?: string;
  id?: string;
  app_user_id?: string;
  original_app_user_id?: string;
  product_id?: string;
  transaction_id?: string;
  store?: string;
  environment?: string;
  price?: number;
  currency?: string;
  cancel_reason?: string;
};

export type WebhookOutcome =
  | { ok: true; handled: "credited" | "duplicate" | "refunded" | "ignored" }
  | { ok: false; retryable: boolean; reason: string };

export async function handleRevenueCatEvent(event: RevenueCatEvent): Promise<WebhookOutcome> {
  const type = (event.type ?? "").toUpperCase();
  const store = storeFromRevenueCat(event.store);
  const transactionId = event.transaction_id ?? "";

  if (type === "TEST") return { ok: true, handled: "ignored" };

  if (type === "NON_RENEWING_PURCHASE") {
    if (!transactionId || !event.product_id) {
      return { ok: false, retryable: false, reason: "missing_transaction" };
    }
    const userId = [event.app_user_id, event.original_app_user_id].find((id) => id && UUID.test(id));
    if (!userId) return { ok: true, handled: "ignored" };
    const input: CreditInput = {
      userId,
      store,
      transactionId,
      productId: event.product_id,
      sandbox: (event.environment ?? "").toUpperCase() === "SANDBOX",
      price: typeof event.price === "number" ? event.price : null,
      currency: event.currency ?? null,
      source: "webhook",
    };
    const result = isFreezieProduct(event.product_id)
      ? await creditFreeziePurchase(input)
      : await creditGemPurchase(input);
    if ("skipped" in result) return { ok: true, handled: "ignored" };
    return { ok: true, handled: result.applied ? "credited" : "duplicate" };
  }

  // A refunded consumable arrives as a cancellation of that transaction.
  if (type === "CANCELLATION" && transactionId && isFreezieProduct(event.product_id)) {
    const { error } = await admin().rpc("mark_freezie_purchase_refunded", {
      p_store: store,
      p_transaction_id: transactionId,
    });
    if (error) mapRpcError(error, "[gem-purchase] mark_freezie_purchase_refunded");
    logger.warn("[gem-purchase] freezie refund", { store, transactionId, reason: event.cancel_reason });
    return { ok: true, handled: "refunded" };
  }
  if (type === "CANCELLATION" && transactionId && packByProductId(event.product_id)) {
    const { error } = await admin().rpc("mark_gem_purchase_refunded", {
      p_store: store,
      p_transaction_id: transactionId,
    });
    if (error) mapRpcError(error, "[gem-purchase] mark_gem_purchase_refunded");
    logger.warn("[gem-purchase] refund", { store, transactionId, reason: event.cancel_reason });
    return { ok: true, handled: "refunded" };
  }

  return { ok: true, handled: "ignored" };
}

/* --------------------------------------------------------------------- sync */

type RevenueCatPurchase = {
  id?: string;
  store_transaction_id?: string;
  store?: string;
  is_sandbox?: boolean;
};

type RevenueCatSubscriber = {
  subscriber?: { non_subscriptions?: Record<string, RevenueCatPurchase[]> };
};

/**
 * Reads the user's one-time purchases from RevenueCat and credits any gem
 * pack or Freezie not yet credited. Returns how many were newly applied and
 * the balances.
 */
export async function syncGemPurchases(
  userId: string,
): Promise<{ credited: number; gemBalance: number | null; freezieBalance: number | null }> {
  const key = process.env.REVENUECAT_SECRET_API_KEY?.trim();
  if (!key) throw new Error("revenuecat_not_configured");

  const response = await fetch(`${REVENUECAT_API}/subscribers/${encodeURIComponent(userId)}`, {
    headers: { authorization: `Bearer ${key}`, accept: "application/json" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`revenuecat_${response.status}`);
  const body = (await response.json()) as RevenueCatSubscriber;

  let credited = 0;
  let gemBalance: number | null = null;
  let freezieBalance: number | null = null;
  for (const [productId, purchases] of Object.entries(body.subscriber?.non_subscriptions ?? {})) {
    if (isFreezieProduct(productId)) {
      for (const p of purchases) {
        const transactionId = p.store_transaction_id || p.id;
        if (!transactionId) continue;
        const result = await creditFreeziePurchase({
          userId,
          store: storeFromRevenueCat(p.store),
          transactionId,
          productId,
          sandbox: Boolean(p.is_sandbox),
          source: "sync",
        });
        if ("skipped" in result) continue;
        freezieBalance = result.freezieBalance;
        if (result.applied) credited += 1;
      }
      continue;
    }
    if (!packByProductId(productId)) continue;
    for (const p of purchases) {
      const transactionId = p.store_transaction_id || p.id;
      if (!transactionId) continue;
      const result = await creditGemPurchase({
        userId,
        store: storeFromRevenueCat(p.store),
        transactionId,
        productId,
        sandbox: Boolean(p.is_sandbox),
        source: "sync",
      });
      if ("skipped" in result) continue;
      gemBalance = result.gemBalance;
      if (result.applied) credited += 1;
    }
  }
  return { credited, gemBalance, freezieBalance };
}
