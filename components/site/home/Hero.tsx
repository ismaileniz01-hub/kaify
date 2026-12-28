"use client";

import Link from "next/link";
import { TRIAL_DAYS, TRIAL_PRICE_USD } from "@/lib/billing/trial";
import { PRICING_PLANS, formatPrice, getYearlyMonthlyEquivalent } from "@/lib/marketing/pricing-plans";
import { useLang } from "../texts";
import { TeamDemo } from "./TeamDemo";

export function Hero() {
  const { t } = useLang();
  return (
    <section className="s-hero">
      <div className="s-wrap s-hero__grid">
        <div className="s-hero__copy">
          <h1 className="s-h1">{t("site.hero.title")}</h1>
          <p className="s-lead">{t("site.hero.body")}</p>
          <div className="s-hero__go">
            <Link href="/signup" className="s-btn">
              {t("site.hero.cta")}
            </Link>
            <Link href="/pricing" className="s-link">
              {t("site.hero.plans")}
            </Link>
          </div>
          <p className="s-small">
            {t("site.hero.price", {
              price: formatPrice(getYearlyMonthlyEquivalent(PRICING_PLANS[0])),
              days: TRIAL_DAYS,
              trial: formatPrice(TRIAL_PRICE_USD),
            })}
          </p>
        </div>
        <TeamDemo />
      </div>
    </section>
  );
}

const FACTS = ["moves", "languages", "photos", "ads"] as const;

export function Facts() {
  const { t } = useLang();
  return (
    <section className="s-facts" aria-label={t("site.facts.label")}>
      <ul className="s-wrap">
        {FACTS.map((fact) => (
          <li key={fact}>{t(`site.facts.${fact}`)}</li>
        ))}
      </ul>
    </section>
  );
}
