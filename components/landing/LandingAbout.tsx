"use client";

import {
  BarChart3,
  Check,
  Dumbbell,
  Flame,
  Gem,
  MessageCircle,
  PersonStanding,
  PieChart,
  Salad,
} from "lucide-react";
import { useLang } from "@/lib/lang-context";
import { PRICING_PLANS, formatPrice } from "@/lib/marketing/pricing-plans";
import { SplitWords } from "./SplitWords";

const PILLARS = [
  { icon: BarChart3, key: "analytics", color: "#3ddc97" },
  { icon: MessageCircle, key: "coaching", color: "#5aa9ff" },
  { icon: Flame, key: "streaks", color: "#ff8a3d" },
  { icon: Gem, key: "rewards", color: "#ffc861" },
] as const;

/** What hiring each piece separately typically costs (same figures as before the redesign). */
const ELSEWHERE = [
  { key: "trainer", price: "$50+", icon: Dumbbell },
  { key: "nutrition", price: "$40+", icon: Salad },
  { key: "calories", price: "$10+", icon: PieChart },
  { key: "posture", price: "$40+", icon: PersonStanding },
] as const;

export function LandingAbout() {
  const { t } = useLang();
  const startingPrice = formatPrice(PRICING_PLANS[0].priceMonthly);

  return (
    <section id="about" className="home-section home-about" aria-labelledby="home-about-title">
      <div className="landing-container">
        <header className="home-head" data-reveal>
          <p className="landing-label">{t("landing.about.eyebrow")}</p>
          <h2 id="home-about-title" className="landing-display home-h2">
            {t("landing.about.title_line1")}{" "}
            <span className="home-h2-soft">{t("landing.about.title_accent")}</span>{" "}
            {t("landing.about.title_line3")}
          </h2>
        </header>

        <p className="home-statement" data-words>
          <SplitWords text={t("landing.about.description")} />
        </p>

        <ul className="home-pillars">
          {PILLARS.map((pillar) => (
            <li
              key={pillar.key}
              className="home-pillar"
              data-glow
              style={{ "--accent": pillar.color } as React.CSSProperties}
            >
              <span className="home-pillar-rule" aria-hidden />
              <span className="home-pillar-icon" aria-hidden>
                <pillar.icon className="h-5 w-5" strokeWidth={2} />
              </span>
              <h3 className="home-pillar-title">
                {t(`landing.about.pillar.${pillar.key}.title`)}
              </h3>
              <p className="home-pillar-sub">{t(`landing.about.pillar.${pillar.key}.subtitle`)}</p>
              <p className="home-pillar-desc">
                {t(`landing.about.pillar.${pillar.key}.description`)}
              </p>
            </li>
          ))}
        </ul>

        <div className="home-value" data-scene="value">
          <div className="home-value-copy">
            <p className="landing-label" style={{ "--label-color": "#ff9a9e" } as React.CSSProperties}>
              {t("landing.value.eyebrow")}
            </p>
            <h3 className="landing-display home-h3">
              {t("landing.value.title")} {t("landing.value.title_accent")}
            </h3>

            <ul className="home-receipt">
              {ELSEWHERE.map((item) => (
                <li key={item.key} className="home-receipt-row">
                  <item.icon className="home-receipt-icon h-4 w-4" aria-hidden />
                  <span className="home-receipt-label">{t(`landing.value.item.${item.key}`)}</span>
                  <span className="home-receipt-dots" aria-hidden />
                  <s className="home-receipt-price">{item.price}</s>
                </li>
              ))}
            </ul>
          </div>

          <div className="home-value-card" data-tilt>
            <span className="home-value-card-glow" aria-hidden />
            <span className="landing-value-badge">{t("landing.value.best_value")}</span>
            <div className="home-value-brand">
              <span className="home-value-check" aria-hidden>
                <Check className="h-5 w-5" strokeWidth={2.5} />
              </span>
              <div>
                <p className="home-value-name">Kaify Ai</p>
                <p className="home-value-sub">{t("landing.value.all_in_one")}</p>
              </div>
            </div>
            <p className="home-value-price">
              <span className="home-value-from">{t("landing.value.starting_from")}</span>
              <span className="landing-display home-value-amount">{startingPrice}</span>
            </p>
            <p className="home-value-note">{t("pricing.depends_on_region")}</p>
            <p className="home-value-save">
              {t("landing.value.save_up_to")}{" "}
              <strong>$125+/{t("pricing.unit.month")}</strong>
              <span className="max-sm:hidden">
                {" · "}
                <strong>$1,500+/{t("pricing.unit.year")}</strong>
              </span>
            </p>
            <p className="home-value-note">{t("landing.value.comparison_note")}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
