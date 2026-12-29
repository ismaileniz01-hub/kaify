"use client";

import Image from "next/image";
import { ArrowDown, Shield } from "lucide-react";
import { publicAssetUrl } from "@/lib/public-asset-url";
import { useLang } from "@/lib/lang-context";
import { COACH_ROSTER } from "../coach-roster";

/**
 * Pricing hero: the homepage sky (and its live WebGL aurora), a short promise
 * and the whole coach team in one glance, so the plans are one thumb away.
 */
export function PricingHero() {
  const { t } = useLang();

  return (
    <section className="home-hero pp-hero" aria-labelledby="pp-hero-title" data-scene="hero">
      <div className="home-hero-sky" aria-hidden>
        <span className="home-aurora home-aurora--a" />
        <span className="home-aurora home-aurora--b" />
        <span className="home-aurora home-aurora--c" />
        <span className="home-stars" />
        <canvas className="home-hero-gl" data-hero-gl />
      </div>

      <div className="landing-container pp-hero-inner" data-hero-copy>
        <p className="landing-label home-hero-eyebrow home-enter" style={{ "--d": "240ms" } as React.CSSProperties}>
          {t("pricing.hero.eyebrow")}
        </p>

        <h1 id="pp-hero-title" className="landing-display home-hero-title pp-hero-title" data-hero-title>
          <span className="home-line">
            <span className="home-line-inner" style={{ "--d": "60ms" } as React.CSSProperties}>
              {t("pricing.hero.title")}
            </span>
          </span>{" "}
          <span className="home-line home-line--accent">
            <span className="home-line-inner" style={{ "--d": "160ms" } as React.CSSProperties}>
              {t("pricing.hero.title_accent")}
            </span>
          </span>
        </h1>

        <p className="landing-lead pp-hero-desc home-enter" style={{ "--d": "380ms" } as React.CSSProperties}>
          {t("pricing.hero.description")}
        </p>

        <div className="pp-team home-enter" style={{ "--d": "480ms" } as React.CSSProperties}>
          <span className="pp-team-faces" aria-hidden>
            {COACH_ROSTER.map((coach, i) => (
              <span
                key={coach.id}
                className="home-face pp-team-face"
                style={{ "--coach": coach.color, "--i": i } as React.CSSProperties}
              >
                <Image
                  src={publicAssetUrl(coach.face)}
                  alt=""
                  width={96}
                  height={96}
                  data-cropped={coach.faceIsCropped}
                          style={{ objectPosition: coach.facePosition }}
                />
              </span>
            ))}
          </span>
          <span className="pp-team-text">{t("landing.pricing.bullet3")}</span>
        </div>

        <ul className="pp-trust home-enter" style={{ "--d": "580ms" } as React.CSSProperties}>
          <li>
            <Shield className="h-4 w-4" aria-hidden />
            {t("pricing.hero.secure_checkout")}
          </li>
        </ul>

        <a href="#plans" className="pp-hero-jump home-enter" style={{ "--d": "680ms" } as React.CSSProperties}>
          {t("pricing.plans.pick")}
          <ArrowDown className="h-4 w-4" aria-hidden />
        </a>
      </div>
    </section>
  );
}
