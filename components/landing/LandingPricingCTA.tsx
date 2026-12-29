"use client";

import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Check } from "lucide-react";
import { useLang } from "@/lib/lang-context";
import { PRICING_PLANS, formatPrice, getDailyPrice, getYearlyTotal } from "@/lib/marketing/pricing-plans";

/** Closing scene: Kai at full strength, one decision, two doors. */
export function LandingPricingCTA() {
  const { t } = useLang();

  return (
    <section id="pricing" className="home-section home-final" aria-labelledby="home-final-title">
      <div className="landing-container">
        <div className="home-final-panel" data-reveal>
          <span className="home-final-light" aria-hidden />
          <div className="home-final-copy">
            <h2 id="home-final-title" className="landing-display home-final-title">
              {t("landing.pricing.cta_title")}
            </h2>
            <p className="landing-lead">{t("landing.pricing.cta_subtitle")}</p>

            <ul className="home-final-list">
              {[
                t("landing.pricing.bullet1", {
                  day: formatPrice(getDailyPrice(PRICING_PLANS[0], "yearly")),
                  total: formatPrice(getYearlyTotal(PRICING_PLANS[0])),
                }),
                t("landing.pricing.bullet2"),
                t("landing.pricing.bullet3"),
              ].map((item) => (
                <li key={item}>
                  <span className="home-final-check" aria-hidden>
                    <Check className="h-3.5 w-3.5" strokeWidth={3} />
                  </span>
                  {item}
                </li>
              ))}
            </ul>

            <div className="home-final-ctas">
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
          </div>

          <div className="home-final-kai" data-depth-scroll data-gyro="1.4">
            <span className="home-final-kai-glow" aria-hidden />
            <Image
              src="/avatars/kai-level-4.webp"
              alt={t("landing.streak.kai_alt", { level: 4 })}
              width={502}
              height={512}
              sizes="(min-width: 1024px) 30vw, 70vw"
              className="home-final-kai-img"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
