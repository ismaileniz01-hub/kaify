"use client";

import { useLang } from "@/lib/lang-context";
import type { AppScreenId } from "@/lib/marketing/app-screens";
import { AppPhone } from "./AppPhone";

/** Left to right on wide screens; phones swipe through them, the home screen first. */
const BOARD: readonly { id: AppScreenId; depth: string }[] = [
  { id: "alex", depth: "-1.4" },
  { id: "maya", depth: "-0.6" },
  { id: "home", depth: "0.6" },
  { id: "leo", depth: "-0.6" },
  { id: "week", depth: "-1.4" },
];

/** The app story, told only with real screenshots of the app (lib/marketing/app-screens.ts). */
export function LandingFeatures() {
  const { t } = useLang();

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
          <div
            className="home-board home-board--five"
            data-board
            role="group"
            aria-label={t("landing.screens.example")}
            tabIndex={0}
          >
            {BOARD.map(({ id, depth }) => (
              <div key={id} className={`home-board-col home-board-col--${id === "home" ? "phone" : "side"}`} data-layer={depth}>
                <AppPhone screen={id} main={id === "home"} />
              </div>
            ))}
          </div>
        </div>
        <p className="home-demo-note">{t("landing.screens.example")}</p>
      </div>
    </section>
  );
}
