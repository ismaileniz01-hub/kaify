"use client";

import { Check } from "lucide-react";
import { useLang } from "@/lib/lang-context";
import { AppPhone } from "./AppPhone";

/** The weekly meeting of all four coaches (Pro and Premium only). */
export function LandingTeam() {
  const { t } = useLang();

  return (
    <section id="team" className="home-section home-team" aria-labelledby="home-team-title">
      <div className="landing-container home-team-grid">
        <header className="home-head" data-reveal>
          <p className="landing-label">{t("landing.team.eyebrow")}</p>
          <h2 id="home-team-title" className="landing-display home-h2">
            {t("landing.team.headline")}{" "}
            <span className="home-h2-soft">{t("landing.team.headline_accent")}</span>
          </h2>
          <p className="landing-lead">{t("landing.team.description")}</p>
          <ul className="home-final-list">
            {(["point1", "point2", "point3"] as const).map((point) => (
              <li key={point}>
                <span className="home-final-check" aria-hidden>
                  <Check className="h-3.5 w-3.5" strokeWidth={3} />
                </span>
                {t(`landing.team.${point}`)}
              </li>
            ))}
          </ul>
          <p className="home-team-plans">{t("landing.team.plans")}</p>
        </header>

        <div className="home-team-phone" data-reveal>
          <AppPhone screen="team" />
        </div>
      </div>
    </section>
  );
}
