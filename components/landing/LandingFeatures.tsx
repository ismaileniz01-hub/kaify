"use client";

import { useSyncExternalStore } from "react";
import Image from "next/image";
import { AnimatedStatGrid } from "./AnimatedStatGrid";
import { WeeklyChart } from "@/components/analytics/WeeklyChart";
import { MacroRing } from "@/components/analytics/MacroRing";
import { useScrollReveal } from "@/hooks/useScrollReveal";
import { useLang } from "@/lib/lang-context";
import { SAMPLE_STEPS } from "./sample-steps";

function AnimatedMacros() {
  const { ref, visible } = useScrollReveal<HTMLDivElement>({ threshold: 0.3 });
  const { t } = useLang();

  return (
    <div ref={ref} className="grid grid-cols-3 gap-2 sm:gap-4">
      <MacroRing label={t("macro.protein")} value="142g" percent={visible ? 72 : 0} color="#3b82f6" gradient="blue" />
      <MacroRing label={t("macro.carbs")} value="210g" percent={visible ? 55 : 0} color="#22c55e" gradient="green" />
      <MacroRing label={t("macro.fat")} value="58g" percent={visible ? 80 : 0} color="#f97316" gradient="orange" />
    </div>
  );
}

const noSubscribe = () => () => {};

/**
 * True once hydrated. The chart formats weekdays and numbers with the
 * visitor's language, which the static HTML cannot know, so the sample week
 * is drawn only after hydration (the board starts below the fold, so the swap
 * is never seen and causes no visible shift).
 */
function useHydrated() {
  return useSyncExternalStore(noSubscribe, () => true, () => false);
}

/**
 * The analytics story is told with the product's own components (StatCard,
 * WeeklyChart, MacroRing) and a real screenshot of the app's home screen,
 * laid out as one board that straightens as it scrolls into view.
 */
export function LandingFeatures() {
  const { t } = useLang();
  const hydrated = useHydrated();

  return (
    <section id="features" className="home-section home-features" aria-labelledby="home-features-title">
      <div className="landing-container">
        <header className="home-head" data-reveal style={{ "--label-color": "#7cc4ff" } as React.CSSProperties}>
          <p className="landing-label">{t("landing.features.eyebrow")}</p>
          <h2 id="home-features-title" className="landing-display home-h2">
            {t("landing.features.headline")}{" "}
            <span className="home-h2-soft">{t("landing.features.headline_accent")}</span>
          </h2>
          <p className="landing-lead">{t("landing.features.description")}</p>
        </header>

        <div className="home-board-scene" data-scene="board">
          <div className="home-board" data-board>
            <div className="home-board-col home-board-col--stats" data-layer="-1" data-explode>
              <AnimatedStatGrid />
            </div>

            <div className="home-board-col home-board-col--phone" data-layer="0.6">
              <div className="home-phone" data-phone>
                <span className="home-phone-glare" aria-hidden />
                <Image
                  src="/marketing/app-home.webp"
                  alt=""
                  width={600}
                  height={1067}
                  sizes="(min-width: 1024px) 20vw, 60vw"
                  className="home-phone-screen"
                />
              </div>
            </div>

            <div className="home-board-col home-board-col--charts" data-layer="-1.4">
              <div className="home-weekly">
                <WeeklyChart stepsData={hydrated ? SAMPLE_STEPS : undefined} />
              </div>
              <div className="home-macros">
                <p className="home-macros-title">{t("landing.features.daily_macros")}</p>
                <AnimatedMacros />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
