import type { ReactNode } from "react";
import { CookieConsentBanner } from "@/components/consent/CookieConsentBanner";
import { OptionalAnalytics } from "@/components/consent/OptionalAnalytics";
import { marketingFontClass } from "@/components/landing/fonts";
import "@fontsource-variable/google-sans-flex/rond.css";
import "lenis/dist/lenis.css";
import "../styles/marketing/landing.css";
import "../styles/marketing/landing-sections.css";
import "../styles/marketing/landing-extras.css";
import "../styles/marketing/pricing-signup.css";
import "../styles/marketing/home-hero.css";
import "../styles/marketing/home-story.css";
import "../styles/marketing/home-coaches.css";
import "../styles/marketing/home-progress.css";
import "../styles/marketing/home-close.css";
import "../styles/marketing/home-motion.css";
import "../styles/marketing/home-demos.css";
/* Details first: pricing-page.css ends with the phone overrides for both. */
import "../styles/marketing/pricing-details.css";
import "../styles/marketing/pricing-page.css";
import "../styles/marketing/pricing-ladder.css";
import "../styles/marketing/pricing-finder.css";
import "../styles/marketing/home-climb.css";
import "../styles/marketing/home-analytics.css";
import "../styles/marketing/no-ads.css";

/**
 * Public marketing / legal routes — statically prerendered and served from
 * cache. Do not read request headers or cookies here: that forces a server
 * render on every request. Middleware sends a nonce-less CSP for these paths.
 */
export default function MarketingLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <>
      <div id="main-content" tabIndex={-1} className={marketingFontClass}>
        {children}
      </div>
      <CookieConsentBanner />
      <OptionalAnalytics />
    </>
  );
}
