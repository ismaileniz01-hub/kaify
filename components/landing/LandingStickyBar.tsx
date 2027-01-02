"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useLang } from "@/lib/lang-context";
import { PRICING_PLANS, formatPrice, getDailyPrice, getYearlyTotal } from "@/lib/marketing/pricing-plans";

/**
 * Phones and tablets: once the hero's buttons have scrolled away, a slim bar
 * keeps the price and the plan button in reach. It steps aside again where
 * the page already offers the same choice (the closing panel and the footer).
 */
export function LandingStickyBar() {
  const { t } = useLang();
  const [show, setShow] = useState(false);
  const day = formatPrice(getDailyPrice(PRICING_PLANS[0], "yearly"));
  const total = formatPrice(getYearlyTotal(PRICING_PLANS[0]));

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const hero = document.querySelector('[data-scene="hero"] .home-hero-ctas');
    const blockers = Array.from(document.querySelectorAll("#pricing, .landing-footer"));
    if (!hero) return;
    const visible = new Map<Element, boolean>();
    let heroPassed = false;

    const update = () => setShow(heroPassed && !blockers.some((el) => visible.get(el)));
    const heroObserver = new IntersectionObserver(([entry]) => {
      // Passed = scrolled above the top of the viewport, not merely off-screen below.
      heroPassed = !entry.isIntersecting && entry.boundingClientRect.top < 0;
      update();
    });
    const blockObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => visible.set(entry.target, entry.isIntersecting));
        update();
      },
      { rootMargin: "0px 0px -15% 0px" },
    );
    heroObserver.observe(hero);
    blockers.forEach((el) => blockObserver.observe(el));
    return () => {
      heroObserver.disconnect();
      blockObserver.disconnect();
    };
  }, []);

  return (
    <div className="home-sticky" data-show={show} inert={!show}>
      <p className="home-sticky-price">
        <span className="home-sticky-amount">
          {day}
          <span className="home-sticky-unit">/{t("pricing.unit.day")}</span>
        </span>
        <span className="home-sticky-from">{t("pricing.day.charged_year", { amount: total })}</span>
      </p>
      <Link href="/pricing" className="landing-btn landing-btn--primary home-sticky-cta">
        {t("landing.pricing.explore_plans")}
        <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
      </Link>
    </div>
  );
}
