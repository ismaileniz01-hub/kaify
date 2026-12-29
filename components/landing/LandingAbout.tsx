"use client";

import {
  BarChart3,
  Camera,
  Check,
  Dumbbell,
  Flame,
  Gem,
  Headset,
  PieChart,
  ScanLine,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useLang } from "@/lib/lang-context";
import {
  ELSEWHERE_PRICE,
  PRICING_PLANS,
  formatPrice,
  getDailyPrice,
  getElsewhereTotal,
  getMonthlySaving,
  getYearlyTotal,
} from "@/lib/marketing/pricing-plans";
import { AboutChart } from "./AboutChart";
import { SplitWords } from "./SplitWords";

const PILLARS = [
  { icon: Users, key: "team", color: "#b48cff" },
  { icon: Dumbbell, key: "workouts", color: "#ff5c61" },
  { icon: Camera, key: "meals", color: "#3ddc97" },
  { icon: ScanLine, key: "body", color: "#5aa9ff" },
  { icon: BarChart3, key: "analytics", color: "#7cc4ff" },
  { icon: Flame, key: "streaks", color: "#ff8a3d" },
  { icon: Gem, key: "rewards", color: "#ffc861" },
  { icon: ShieldCheck, key: "privacy", color: "#3ddc97" },
] as const;

/** The same kinds of help bought one by one, and the coach who does it here. */
const ELSEWHERE = [
  { key: "calories", icon: PieChart },
  { key: "workout", icon: Dumbbell },
  { key: "body", icon: ScanLine },
  { key: "habit", icon: Flame },
  { key: "coach", icon: Headset },
] as const;

export function LandingAbout() {
  const { t } = useLang();
  const plan = PRICING_PLANS[0];

  return (
    <section id="about" className="home-section home-about" aria-labelledby="home-about-title">
      <div className="landing-container">
        <div className="home-about-intro">
          <header className="home-head" data-reveal>
            <p className="landing-label">{t("landing.about.eyebrow")}</p>
            <h2 id="home-about-title" className="landing-display home-h2">
              {t("landing.about.title_line1")}{" "}
              <span className="home-h2-soft">{t("landing.about.title_accent")}</span>{" "}
              {t("landing.about.title_line3")}
            </h2>
          </header>

          <AboutChart />

          <p className="home-statement" data-words>
            <SplitWords text={t("landing.about.description")} />
          </p>
        </div>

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
              {t("landing.value.title")}
            </h3>

            <ul className="home-receipt">
              {ELSEWHERE.map((item) => (
                <li key={item.key} className="home-receipt-row">
                  <item.icon className="home-receipt-icon h-4 w-4" aria-hidden />
                  <span className="home-receipt-label">{t(`landing.value.item.${item.key}`)}</span>
                  <span className="home-receipt-dots" aria-hidden />
                  <s className="home-receipt-price">{formatPrice(ELSEWHERE_PRICE[item.key])}</s>
                </li>
              ))}
              <li className="home-receipt-total">
                <span className="home-receipt-label">{t("landing.value.total")}</span>
                <span className="home-receipt-dots" aria-hidden />
                <strong>{formatPrice(getElsewhereTotal(plan))}</strong>
              </li>
            </ul>
            <p className="home-value-note">{t("landing.value.source")}</p>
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
              <span className="landing-display home-value-amount">
                {formatPrice(getDailyPrice(plan, "yearly"))}
                <span className="home-value-unit">/{t("pricing.unit.day")}</span>
              </span>
            </p>
            <p className="home-value-charged">
              {t("pricing.day.charged_year", { amount: formatPrice(getYearlyTotal(plan)) })}
            </p>
            <p className="home-value-save">
              {t("landing.value.save_line", { amount: getMonthlySaving(plan, "yearly") })}
            </p>
            <p className="home-value-note">{t("landing.value.comparison_note")}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
