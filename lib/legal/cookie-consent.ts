import { COOKIES_VERSION } from "@/lib/legal/constants";

/** Browser cookie preference (non-essential / analytics). Essential auth cookies always apply. */

export const COOKIE_CONSENT_KEY = "kaify_cookie_consent";
export const COOKIE_CONSENT_VERSION = COOKIES_VERSION;
/** K-081: dispatched to reopen the preferences panel (footer, cookie page). */
export const OPEN_COOKIE_PREFERENCES_EVENT = "kaify:open-cookie-preferences";

export type CookieConsentChoice = "accepted" | "rejected";

export type StoredCookieConsent = {
  choice: CookieConsentChoice;
  version: string;
  at: string;
};

export function readCookieConsent(): StoredCookieConsent | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(COOKIE_CONSENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredCookieConsent;
    if (parsed.version !== COOKIE_CONSENT_VERSION) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeCookieConsent(choice: CookieConsentChoice): void {
  const record: StoredCookieConsent = {
    choice,
    version: COOKIE_CONSENT_VERSION,
    at: new Date().toISOString(),
  };
  localStorage.setItem(COOKIE_CONSENT_KEY, JSON.stringify(record));
  window.dispatchEvent(new CustomEvent("kaify:cookie-consent", { detail: record }));
}

/**
 * K-081: Global Privacy Control (Sec-GPC / navigator.globalPrivacyControl).
 * The cookie policy promises to honor it: optional cookies stay off while it
 * is on, whatever was stored before.
 */
export function hasGlobalPrivacyControl(): boolean {
  if (typeof navigator === "undefined") return false;
  return (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
}

export function hasAnalyticsConsent(): boolean {
  if (hasGlobalPrivacyControl()) return false;
  return readCookieConsent()?.choice === "accepted";
}

/** A choice is on record, or GPC already answered "no" for optional cookies. */
export function hasCookieConsentChoice(): boolean {
  return hasGlobalPrivacyControl() || readCookieConsent() !== null;
}

/** K-081: reopen the preferences panel to change or withdraw a choice. */
export function openCookiePreferences(): void {
  window.dispatchEvent(new Event(OPEN_COOKIE_PREFERENCES_EVENT));
}
