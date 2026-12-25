import type { Metadata } from "next";
import type { ReactNode } from "react";
import { headers } from "next/headers";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { AppShellProviders } from "@/components/providers/AppShellProviders";
import { CookieConsentBanner } from "@/components/consent/CookieConsentBanner";
import { NavigationExperience } from "@/components/navigation/NavigationExperience";
import { AppChrome } from "@/components/navigation/AppChrome";
import { RequestLangProvider } from "@/components/i18n/RequestLangProvider";
import { HtmlLangScript } from "@/components/i18n/HtmlLangScript";
import { requestLang } from "@/lib/i18n/request-lang";
// K-120: light-theme.css is not loaded while LIGHT_THEME_ENABLED is false
// (lib/theme-context.tsx); import it here again when the light theme returns.
import "../styles/marketing/landing.css";
import "../styles/marketing/landing-sections.css";
import "../styles/marketing/landing-extras.css";
import "../styles/marketing/pricing-signup.css";
import "@fontsource-variable/google-sans-flex/rond.css";
import "../styles/app/tokens.css";
import "../styles/app/components.css";
import "../styles/app/motion.css";
import "../styles/app/arrival.css";
import "../styles/app/arrival-brand.css";
import "../styles/app/analytics.css";
import "../styles/app/analytics-effects.css";
import "../styles/app/analytics-board.css";
import "../styles/app/analytics-steps.css";
import "../styles/app/home.css";
import "../styles/app/home-hero.css";
import "../styles/app/home-board.css";
import "../styles/app/home-chart.css";
import "../styles/app/chat.css";
import "../styles/app/messages-effects.css";
import "../styles/app/chat-thread.css";
import "../styles/app/chat-message-motion.css";
import "../styles/app/chat-extras.css";
import "../styles/app/streak-share.css";
import "../styles/app/streak.css";
import "../styles/app/streak-road.css";
import "../styles/app/streak-road-fx.css";
import "../styles/app/market-store.css";
import "../styles/app/market-icons.css";
import "../styles/app/library.css";
import "../styles/app/form-coach.css";
import "../styles/app/form-judge.css";
import "../styles/app/workout-run.css";
import "../styles/app/leaderboard.css";
import "../styles/app/settings.css";

/** Default: product chrome is not indexed. Pricing overrides to INDEX. */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * Middleware sends a per-request CSP nonce with 'strict-dynamic'. Prerendered
 * HTML has no nonce on Next's scripts, so the browser blocks them all and the
 * page never hydrates (frozen "Welcome, …" / skeletons). Render per request.
 */
export const dynamic = "force-dynamic";

/** Authenticated product shell (+ pricing/signup marketing styles). */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const lang = await requestLang();
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <RequestLangProvider lang={lang}>
      <HtmlLangScript lang={lang} nonce={nonce} />
      <ToastProvider>
        <AppShellProviders>
          <NavigationExperience>
            <AppChrome>
              <div id="main-content" tabIndex={-1}>
                {children}
              </div>
            </AppChrome>
          </NavigationExperience>
          <CookieConsentBanner />
        </AppShellProviders>
      </ToastProvider>
    </RequestLangProvider>
  );
}
