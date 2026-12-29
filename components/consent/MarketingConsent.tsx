"use client";

import { CookieConsentBanner } from "./CookieConsentBanner";
import { OptionalAnalytics } from "./OptionalAnalytics";

/**
 * The cookie banner for the public pages. It has a file of its own on purpose:
 * a client component that two layouts import directly is loaded together with
 * the code of the other layout, here 100 KB of the signed-in app.
 */
export function MarketingConsent() {
  return (
    <>
      <CookieConsentBanner />
      <OptionalAnalytics />
    </>
  );
}
