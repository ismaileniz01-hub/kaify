/**
 * Gem packs sold for real money through the App Store and Google Play
 * (RevenueCat). The product ids must match the consumable products created
 * in App Store Connect, the Play Console and RevenueCat. The USD price is
 * only a fallback label: in the app the store's own localized price is shown.
 */

export type GemPackId = "pouch" | "chest" | "vault" | "hoard";

export type GemPack = {
  id: GemPackId;
  productId: string;
  gems: number;
  usd: number;
  /** 1–4: drives the size of the pack's art. */
  tier: 1 | 2 | 3 | 4;
  badge?: "popular" | "best";
};

export const GEM_PACKS: readonly GemPack[] = [
  { id: "pouch", productId: "kaify_gems_300", gems: 300, usd: 1.99, tier: 1 },
  { id: "chest", productId: "kaify_gems_1000", gems: 1000, usd: 4.99, tier: 2 },
  { id: "vault", productId: "kaify_gems_2200", gems: 2200, usd: 9.99, tier: 3, badge: "popular" },
  { id: "hoard", productId: "kaify_gems_6000", gems: 6000, usd: 24.99, tier: 4, badge: "best" },
];

/**
 * One Freezie for real money ($0.99), a consumable like the gem packs. It
 * must exist in App Store Connect, the Play Console and RevenueCat under this
 * id. The server credits it with credit_freezie_purchase.
 */
export const FREEZIE_PRODUCT = { productId: "kaify_freezie_1", freezies: 1, usd: 0.99 } as const;

export function isFreezieProduct(productId: string | null | undefined): boolean {
  return Boolean(productId) && productId!.split(":")[0] === FREEZIE_PRODUCT.productId;
}

export function packByProductId(productId: string | null | undefined): GemPack | null {
  if (!productId) return null;
  // Google Play ids can carry a ":base-plan" suffix; consumables do not, but be lenient.
  const id = productId.split(":")[0];
  return GEM_PACKS.find((p) => p.productId === id) ?? null;
}

/**
 * How many more gems per dollar a pack gives than the smallest one, in whole
 * percent (0 for the smallest). Computed from the catalog, never typed in.
 */
export function packBonusPercent(pack: GemPack): number {
  const base = GEM_PACKS[0];
  const rate = pack.gems / pack.usd;
  const baseRate = base.gems / base.usd;
  return Math.max(0, Math.round((rate / baseRate - 1) * 100));
}

export function formatUsd(usd: number): string {
  return `$${usd.toFixed(2)}`;
}
