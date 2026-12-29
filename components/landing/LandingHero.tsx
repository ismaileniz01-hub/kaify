"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Smartphone } from "lucide-react";
import { publicAssetUrl } from "@/lib/public-asset-url";
import { useLang } from "@/lib/lang-context";
import { PRICING_PLANS, formatPrice, getDailyPrice, getYearlyTotal } from "@/lib/marketing/pricing-plans";
import { COACH_ROSTER } from "./coach-roster";
import { requestCoach } from "./coach-events";
import { StoreBadges } from "./StoreBadges";

/** Alex, Maya and Leo orbit Kai in the hero; Kai holds the centre. */
const SATELLITES = COACH_ROSTER.filter((coach) => coach.id !== "kai");

type CoachKey = "landing.coaches.alex.role";
const coachKey = (id: string, field: string) => `landing.coaches.${id}.${field}` as CoachKey;

export function LandingHero() {
  const { t } = useLang();
  const day = formatPrice(getDailyPrice(PRICING_PLANS[0], "yearly"));
  const total = formatPrice(getYearlyTotal(PRICING_PLANS[0]));

  return (
    <section className="home-hero" aria-labelledby="home-hero-title" data-scene="hero">
      <div className="home-hero-sky" aria-hidden>
        <span className="home-aurora home-aurora--a" />
        <span className="home-aurora home-aurora--b" />
        <span className="home-aurora home-aurora--c" />
        <span className="home-hero-horizon" />
        <span className="home-stars" />
        {/* The motion layer paints a live aurora here (WebGL); the CSS sky stays as the fallback. */}
        <canvas className="home-hero-gl" data-hero-gl />
      </div>

      <div className="landing-container home-hero-inner">
        <div className="home-hero-copy" data-hero-copy>
          <p className="landing-label home-hero-eyebrow home-enter" style={{ "--d": "260ms" } as React.CSSProperties}>
            {t("landing.hero.eyebrow")}
          </p>

          <h1 id="home-hero-title" className="landing-display home-hero-title" data-hero-title>
            <span className="home-line">
              <span className="home-line-inner" style={{ "--d": "80ms" } as React.CSSProperties}>
                {t("landing.hero.title_line1")}
              </span>
            </span>{" "}
            <span className="home-line home-line--accent">
              <span className="home-line-inner" style={{ "--d": "170ms" } as React.CSSProperties}>
                {t("landing.hero.title_accent")}
              </span>
            </span>{" "}
            <span className="home-line">
              <span className="home-line-inner" style={{ "--d": "240ms" } as React.CSSProperties}>
                {t("landing.hero.title_line3")}
              </span>
            </span>
          </h1>

          <p className="landing-lead home-hero-desc home-enter" style={{ "--d": "420ms" } as React.CSSProperties}>
            {t("landing.hero.description")}
          </p>

          <div className="home-hero-ctas home-enter" style={{ "--d": "520ms" } as React.CSSProperties}>
            <span className="landing-magnet" data-magnetic>
              <Link href="/pricing" className="landing-btn landing-btn--primary landing-btn--lg">
                {t("landing.pricing.explore_plans")}
                <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
              </Link>
            </span>
            <Link href="/signup" className="landing-btn landing-btn--ghost landing-btn--lg">
              {t("landing.nav.signup")}
            </Link>
          </div>

          <p className="home-hero-hint home-enter" style={{ "--d": "600ms" } as React.CSSProperties}>
            {t("landing.hero.price_hint", { day, total })}
          </p>

          <StoreBadges className="home-enter" />
        </div>

        <div className="home-hero-stage" data-hero-stage>
          <div className="home-stage-depth" data-depth="0.4">
            <span className="home-ring home-ring--outer" aria-hidden />
            <span className="home-ring home-ring--inner" aria-hidden />
            <span className="home-stage-halo" aria-hidden />
          </div>

          <div className="home-stage-kai" data-depth="1">
            <div className="home-stage-kai-in">
              <div className="home-kai-float" data-hero-kai>
                <Image
                  src="/avatars/kai-level-2.webp"
                  alt={t("landing.hero.kai_alt")}
                  width={503}
                  height={512}
                  priority
                  sizes="(min-width: 1024px) 34vw, 62vw"
                  className="home-kai-img"
                />
              </div>
            </div>
          </div>

          <ul className="home-satellites" data-depth="1.6">
            {SATELLITES.map((coach, i) => (
              <li
                key={coach.id}
                className={`home-satellite-item home-satellite--${coach.id} home-enter`}
                style={
                  {
                    "--coach": coach.color,
                    "--d": `${640 + i * 90}ms`,
                  } as React.CSSProperties
                }
              >
                <a
                  href="#coaches"
                  className="home-satellite"
                  aria-label={`${coach.name}, ${t(coachKey(coach.id, "role"))}`}
                  onClick={() => requestCoach(COACH_ROSTER.indexOf(coach))}
                >
                  <span className="home-face">
                    <Image
                      src={publicAssetUrl(coach.face)}
                      alt=""
                      width={96}
                      height={96}
                      data-cropped={coach.faceIsCropped}
                          style={{ objectPosition: coach.facePosition }}
                    />
                  </span>
                  <span className="home-satellite-text" aria-hidden>
                    <span className="home-satellite-name">{coach.name}</span>
                    <span className="home-satellite-role">{t(coachKey(coach.id, "role"))}</span>
                  </span>
                  <span className="home-satellite-bubble" aria-hidden>
                    {t(coachKey(coach.id, "quote"))}
                  </span>
                </a>
              </li>
            ))}
          </ul>

          {/* Shown by the motion layer only where tilt needs a permission tap (iOS). */}
          <button type="button" className="home-motion-toggle" data-motion-toggle hidden>
            <Smartphone className="h-4 w-4" aria-hidden />
            {t("landing.hero.motion_toggle")}
          </button>
        </div>
      </div>

      <a href="#about" className="home-scroll-cue" aria-label={t("landing.hero.scroll_down")}>
        <span className="home-scroll-line" aria-hidden />
      </a>
    </section>
  );
}
