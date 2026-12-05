/**
 * Public store URLs for marketing CTAs. K-085: the apps are not listed yet,
 * so a store button only renders once its listing URL is configured;
 * a guessed default URL was a 404 on the conversion path.
 */
import { NATIVE_APP_ID } from "@/lib/app-url";

export const APP_STORE_URL: string | null =
  process.env.NEXT_PUBLIC_APP_STORE_URL?.trim() || null;

export const PLAY_STORE_URL: string | null =
  process.env.NEXT_PUBLIC_PLAY_STORE_URL?.trim() || null;

/** The Play listing a published build will have (for config checks). */
export const PLAY_STORE_LISTING_URL = `https://play.google.com/store/apps/details?id=${NATIVE_APP_ID}`;

export type MobileStore = "ios" | "android" | "unknown";

export function detectMobileStore(
  userAgent = typeof navigator !== "undefined" ? navigator.userAgent : "",
): MobileStore {
  const ua = userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return "ios";
  if (/android/.test(ua)) return "android";
  return "unknown";
}

export function storeUrlForDevice(store: MobileStore = detectMobileStore()): string | null {
  if (store === "ios") return APP_STORE_URL;
  return PLAY_STORE_URL;
}
