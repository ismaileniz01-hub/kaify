"use client";

import Image from "next/image";
import { useLang } from "@/lib/lang-context";
import { boardScreens, type AppScreen } from "@/lib/marketing/app-screens";

function Phone({ screen, side = false, alt }: { screen: AppScreen; side?: boolean; alt: string }) {
  return (
    <div className={`home-phone${side ? " home-phone--side" : ""}`} data-phone={side ? undefined : true}>
      <span className="home-phone-glare" aria-hidden />
      <Image
        src={screen.src}
        alt={alt}
        width={screen.width}
        height={screen.height}
        sizes={side ? "(min-width: 1024px) 16vw, 45vw" : "(min-width: 1024px) 20vw, 60vw"}
        className="home-phone-screen"
      />
    </div>
  );
}

/**
 * The app story, told only with real screenshots of the app
 * (lib/marketing/app-screens.ts): the home screen in the middle, and up to
 * two more real screens beside it once they are added. No sample numbers.
 */
export function LandingFeatures() {
  const { t } = useLang();
  const [home, ...sides] = boardScreens();
  const [left, right] = sides;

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

        {home ? (
          <div className="home-board-scene" data-scene="board">
            <div className={`home-board${sides.length === 0 ? " home-board--single" : ""}`} data-board>
              {left ? (
                <div className="home-board-col home-board-col--side" data-layer="-1">
                  <Phone screen={left} side alt={t(left.altKey)} />
                </div>
              ) : null}

              <div className="home-board-col home-board-col--phone" data-layer="0.6">
                <Phone screen={home} alt={t(home.altKey)} />
              </div>

              {right ? (
                <div className="home-board-col home-board-col--side" data-layer="-1.4">
                  <Phone screen={right} side alt={t(right.altKey)} />
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
