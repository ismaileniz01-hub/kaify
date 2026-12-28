import type { ReactNode } from "react";
import { CookieConsentBanner } from "@/components/consent/CookieConsentBanner";
import { OptionalAnalytics } from "@/components/consent/OptionalAnalytics";
import { marketingFontClass } from "@/components/site/fonts";
import "@fontsource-variable/google-sans-flex/rond.css";
import "../styles/site/base.css";
import "../styles/site/home.css";
import "../styles/site/home-more.css";
import "../styles/site/pricing.css";
import "../styles/site/checkout.css";
import "../styles/site/legal.css";
import "../styles/site/help.css";

/**
 * Public marketing / legal routes — statically prerendered and served from
 * cache. Do not read request headers or cookies here: that forces a server
 * render on every request. Middleware sends a nonce-less CSP for these paths.
 * Each page gives its own <main> the id "main-content", the target of the
 * skip link in the root layout.
 */
export default function MarketingLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <>
      <div className={marketingFontClass}>{children}</div>
      <CookieConsentBanner />
      <OptionalAnalytics />
    </>
  );
}
