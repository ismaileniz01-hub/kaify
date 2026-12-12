/**
 * Alternate app icons sold in the market (K-122).
 *
 * The prices mirror buy_app_icon in the database, which is what charges.
 * Each id names an icon in the native projects: an AppIcon-<Name> set in the
 * iOS asset catalog and an .Icon<Name> launcher alias on Android.
 */
export type AppIconId = "classic" | "kai" | "alex" | "maya" | "leo" | "night" | "gold";
export type PaidAppIconId = Exclude<AppIconId, "classic">;

export type AppIconOffer = {
  id: AppIconId;
  price: number;
  /** A coach's own name, the same in every language. */
  name?: string;
  /** Translated name, for the icons that are not a coach. */
  nameKey?: string;
  accent: string;
  rarity: "common" | "rare" | "legendary";
};

export const APP_ICONS: readonly AppIconOffer[] = [
  { id: "classic", price: 0, nameKey: "market.icon.classic", accent: "#a855f7", rarity: "common" },
  { id: "kai", price: 500, name: "Kai", accent: "#a855f7", rarity: "rare" },
  { id: "alex", price: 500, name: "Alex", accent: "#ef3b3b", rarity: "rare" },
  { id: "maya", price: 500, name: "Dr. Maya", accent: "#22c55e", rarity: "rare" },
  { id: "leo", price: 500, name: "Leo", accent: "#3b82f6", rarity: "rare" },
  { id: "night", price: 750, nameKey: "market.icon.night", accent: "#6366f1", rarity: "legendary" },
  { id: "gold", price: 1200, nameKey: "market.icon.gold", accent: "#f5b52e", rarity: "legendary" },
];

export const PAID_APP_ICON_IDS = APP_ICONS.filter((icon) => icon.price > 0).map(
  (icon) => icon.id as PaidAppIconId,
) as [PaidAppIconId, ...PaidAppIconId[]];

export function isAppIconId(value: unknown): value is AppIconId {
  return typeof value === "string" && APP_ICONS.some((icon) => icon.id === value);
}

/** Small preview shown in the market. */
export function appIconPreviewSrc(id: AppIconId): string {
  return `/app-icons/${id}.webp`;
}
