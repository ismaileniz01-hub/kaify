import dynamic from "next/dynamic";
import { LandingNav } from "./LandingNav";
import { LandingHero } from "./LandingHero";
import { LandingAbout } from "./LandingAbout";
import { LandingMarquee } from "./LandingMarquee";
import { LandingFooter } from "./LandingFooter";
import { ProductEventBeacon } from "@/components/analytics/ProductEventBeacon";
import { LandingMotion } from "./motion/LandingMotion";

const LandingCoaches = dynamic(
  () => import("./LandingCoaches").then((m) => m.LandingCoaches),
  { ssr: true },
);
const LandingFeatures = dynamic(
  () => import("./LandingFeatures").then((m) => m.LandingFeatures),
  { ssr: true },
);
const LandingAnalytics = dynamic(
  () => import("./LandingAnalytics").then((m) => m.LandingAnalytics),
  { ssr: true },
);
const LandingNoAds = dynamic(
  () => import("./NoAds").then((m) => m.LandingNoAds),
  { ssr: true },
);
const LandingMoves = dynamic(
  () => import("./LandingMoves").then((m) => m.LandingMoves),
  { ssr: true },
);
const LandingStreak = dynamic(
  () => import("./LandingStreak").then((m) => m.LandingStreak),
  { ssr: true },
);
const LandingLeaderboard = dynamic(
  () => import("./LandingLeaderboard").then((m) => m.LandingLeaderboard),
  { ssr: true },
);
const LandingFAQ = dynamic(
  () => import("./LandingFAQ").then((m) => m.LandingFAQ),
  { ssr: true },
);
const LandingStickyBar = dynamic(
  () => import("./LandingStickyBar").then((m) => m.LandingStickyBar),
  { ssr: true },
);
const LandingPricingCTA = dynamic(
  () => import("./LandingPricingCTA").then((m) => m.LandingPricingCTA),
  { ssr: true },
);

/** Server page: only above-the-fold islands hydrate with the initial JS. */
export function LandingPage() {
  return (
    <div className="landing-site">
      <ProductEventBeacon name="acquisition.landing_viewed" page="landing" />
      <LandingNav />
      <main>
        <LandingHero />
        <LandingMarquee />
        <LandingAbout />
        <LandingCoaches />
        <LandingAnalytics />
        <LandingFeatures />
        <LandingNoAds />
        <LandingMoves />
        <LandingStreak />
        <LandingLeaderboard />
        <LandingFAQ />
        <LandingPricingCTA />
      </main>
      <LandingFooter />
      <LandingStickyBar />
      <LandingMotion />
    </div>
  );
}
