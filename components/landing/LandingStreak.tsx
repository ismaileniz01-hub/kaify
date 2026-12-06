"use client";

import Image from "next/image";
import { Flame } from "lucide-react";
import { KAI_LEVEL_AVATARS, KAI_LEVEL_THRESHOLDS } from "@/lib/kai-level";
import { useLang } from "@/lib/lang-context";

/** Day each level unlocks, from the product's own thresholds (1, 31, 61, 120). */
const LEVELS = KAI_LEVEL_THRESHOLDS.map((step) => ({
  ...step,
  day: Math.max(1, step.minStreak),
}));
const GOAL_DAY = LEVELS[LEVELS.length - 1].day;

/**
 * Kai's evolution. Wide screens show the four forms as one line-up along a
 * streak line; phones show a single Kai above a compact rail of the four
 * levels. With motion on, the section holds while you scroll, the day counter
 * climbs to 120 and each form lights up (or Kai grows) as its day is reached,
 * driven by the motion layer through data-level / data-lit / data-pinned;
 * nothing here depends on it.
 */
export function LandingStreak() {
  const { t } = useLang();

  return (
    <section id="streak" className="home-section home-streak" aria-labelledby="home-streak-title" data-scene="streak">
      <div className="home-streak-track">
        <div className="home-streak-sticky">
          <div className="landing-container home-streak-grid">
            <header className="home-head" style={{ "--label-color": "#ffae73" } as React.CSSProperties}>
              <p className="landing-label">{t("landing.streak.eyebrow")}</p>
              <h2 id="home-streak-title" className="landing-display home-h2">
                {t("landing.streak.headline")}{" "}
                <span className="home-h2-ember">{t("landing.streak.headline_accent")}</span>
              </h2>
              <p className="landing-lead">{t("landing.streak.description")}</p>

              <p className="home-streak-counter" aria-hidden>
                <Flame className="home-streak-flame" />
                <span className="landing-display home-streak-count" data-streak-count>
                  {GOAL_DAY}
                </span>
                <span className="home-streak-unit">{t("streak.days")}</span>
              </p>
            </header>

            <div className="home-evo" data-evo data-level="4">
              {/* Phones: one Kai that grows in place as the day counter climbs. */}
              <div className="home-evo-stage" aria-hidden data-evo-stage data-level="4" data-gyro="1.2">
                <span className="home-evo-stage-glow" />
                {LEVELS.map((step) => (
                  <Image
                    key={step.level}
                    src={KAI_LEVEL_AVATARS[step.level]}
                    alt=""
                    width={503}
                    height={512}
                    sizes="62vw"
                    className="home-evo-stage-img"
                    data-stage-level={step.level}
                  />
                ))}
              </div>
              <ol className="home-evo-list">
                {LEVELS.map((step) => (
                  <li key={step.level} className="home-evo-step" data-step={step.level} data-day={step.day}>
                    <figure className="home-evo-figure">
                      <span className="home-evo-glow" aria-hidden />
                      <Image
                        src={KAI_LEVEL_AVATARS[step.level]}
                        alt={t("landing.streak.kai_alt", { level: step.level })}
                        width={503}
                        height={512}
                        sizes="(min-width: 1024px) 14vw, 40vw"
                        className="home-evo-img"
                      />
                    </figure>
                    <span className="home-evo-rail" aria-hidden>
                      <span className="home-evo-node" />
                    </span>
                    <p className="home-evo-level">{t("landing.streak.level", { level: step.level })}</p>
                    <p className="home-evo-name">{t(step.labelKey)}</p>
                    <p className="home-evo-day">
                      {step.day === 1 ? `1 ${t("streak.day")}` : t("landing.streak.days", { count: step.day })}
                    </p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
