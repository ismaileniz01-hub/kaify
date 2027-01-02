"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowUp } from "lucide-react";
import { useLang } from "@/lib/lang-context";
import { StoreDownloadButtons } from "../StoreDownloadButtons";

/** Closing scene: Kai at full strength, the way back up to the plans, the stores. */
export function PricingFinale({ disclaimer }: { disclaimer: string }) {
  const { t } = useLang();

  return (
    <section id="pricing-final" className="home-section home-final pp-final" aria-labelledby="pp-final-title">
      <div className="landing-container">
        <div className="home-final-panel" data-reveal>
          <span className="home-final-light" aria-hidden />
          <div className="home-final-copy">
            <h2 id="pp-final-title" className="landing-display home-final-title">
              {t("pricing.final.title")}
            </h2>
            <p className="landing-lead">{t("pricing.final.description")}</p>

            <div className="home-final-ctas">
              <span className="landing-magnet" data-magnetic>
                <a href="#plans" className="landing-btn landing-btn--primary landing-btn--lg">
                  {t("pricing.plans.pick")}
                  <ArrowUp className="h-4 w-4" aria-hidden />
                </a>
              </span>
              <Link href="/" className="landing-btn landing-btn--ghost landing-btn--lg">
                {t("pricing.final.back_home")}
              </Link>
            </div>

            <div className="pp-final-stores">
              <StoreDownloadButtons />
            </div>
            <p className="pp-final-note">{disclaimer}</p>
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
