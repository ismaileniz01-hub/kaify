"use client";

import { apiPost } from "@/lib/api/client";
import { getNativePlatform } from "@/lib/native/platform";
import { FREEZIE_PRODUCT, GEM_PACKS, type GemPack } from "@/lib/billing/gem-packs";

/**
 * Gem packs in the native app: RevenueCat over StoreKit / Google Play
 * Billing. The web build never loads the plugin (store rules: digital goods
 * inside the app go through the store; the website does not sell gems).
 */

type Purchases = typeof import("@revenuecat/purchases-capacitor").Purchases;
/** Gem packs are consumables (one-time products), not subscriptions. */
const ONE_TIME = "NON_SUBSCRIPTION" as NonNullable<Parameters<Purchases["getProducts"]>[0]["type"]>;

let ready: Promise<Purchases | null> | null = null;
let configuredFor: string | null = null;

function sdkKey(platform: "ios" | "android"): string | undefined {
  const key =
    platform === "ios"
      ? process.env.NEXT_PUBLIC_REVENUECAT_APPLE_KEY
      : process.env.NEXT_PUBLIC_REVENUECAT_GOOGLE_KEY;
  return key?.trim() || undefined;
}

async function load(userId: string): Promise<Purchases | null> {
  const platform = await getNativePlatform();
  if (platform === "web") return null;
  const apiKey = sdkKey(platform);
  if (!apiKey) return null;
  const { Purchases } = await import("@revenuecat/purchases-capacitor");
  if (configuredFor === null) {
    // Our user id is RevenueCat's app user id, so the webhook knows whom to credit.
    await Purchases.configure({ apiKey, appUserID: userId });
    configuredFor = userId;
  } else if (configuredFor !== userId) {
    await Purchases.logIn({ appUserID: userId });
    configuredFor = userId;
  }
  return Purchases;
}

function purchases(userId: string): Promise<Purchases | null> {
  if (!ready || configuredFor !== userId) {
    ready = load(userId).catch(() => null);
  }
  return ready;
}

/** True when this device can buy gem packs (native app with a store key). */
export async function iapAvailable(userId: string | null | undefined): Promise<boolean> {
  if (!userId) return false;
  return (await purchases(userId)) !== null;
}

/** Store prices, localized by the store (e.g. "₺84,99"), keyed by product id. */
export async function packPrices(userId: string): Promise<Record<string, string>> {
  const p = await purchases(userId);
  if (!p) return {};
  const { products } = await p.getProducts({
    productIdentifiers: [...GEM_PACKS.map((pack) => pack.productId), FREEZIE_PRODUCT.productId],
    type: ONE_TIME,
  });
  return Object.fromEntries(products.map((product) => [product.identifier, product.priceString]));
}

export type BuyResult =
  | { status: "bought"; gemBalance: number | null }
  | { status: "cancelled" }
  | { status: "unavailable" };

/**
 * Buys a pack, then asks the server to credit it straight away (RevenueCat's
 * webhook would also do it; the server applies each transaction once).
 */
export async function buyPack(userId: string, pack: GemPack): Promise<BuyResult> {
  return buyProduct(userId, pack.productId);
}

/** Buys one Freezie ($0.99, FREEZIE_PRODUCT); the server credits it once. */
export async function buyFreezie(userId: string): Promise<BuyResult> {
  return buyProduct(userId, FREEZIE_PRODUCT.productId);
}

async function buyProduct(userId: string, productId: string): Promise<BuyResult> {
  const p = await purchases(userId);
  if (!p) return { status: "unavailable" };
  const { products } = await p.getProducts({
    productIdentifiers: [productId],
    type: ONE_TIME,
  });
  const product = products[0];
  if (!product) return { status: "unavailable" };
  try {
    await p.purchaseStoreProduct({ product });
  } catch (error) {
    if ((error as { userCancelled?: boolean | null })?.userCancelled) return { status: "cancelled" };
    throw error;
  }
  try {
    const synced = await apiPost<{ credited: number; gemBalance: number | null }>("/api/gems/purchases/sync", {});
    return { status: "bought", gemBalance: synced.gemBalance };
  } catch {
    // Paid but the sync failed: the webhook still credits it shortly.
    return { status: "bought", gemBalance: null };
  }
}
