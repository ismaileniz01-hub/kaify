"use client";

import Link from "next/link";
import { TRAINER_SESSION } from "@/lib/marketing/market-prices";
import { PRICING_PLANS } from "@/lib/marketing/pricing-plans";
import { planFacts } from "../pricing/plan-facts";
import { PlanPrice } from "../pricing/PlanPrice";
import { useLang } from "../texts";

export function Plans() {
  const { t, lang } = useLang();
  return (
    <section id="plans" className="s-section s-plans">
      <div className="s-wrap">
        <header className="s-head">
          <h2 className="s-h2">{t("site.plans.title")}</h2>
          <p className="s-lead">
            {t("site.plans.source", { low: `$${TRAINER_SESSION.low}`, high: `$${TRAINER_SESSION.high}` })}{" "}
            <a href={TRAINER_SESSION.source} target="_blank" rel="noreferrer nofollow">
              {t("site.plans.source_name")}
            </a>
          </p>
        </header>

        <ul className="s-plans__row">
          {PRICING_PLANS.map((plan) => (
            <li key={plan.id}>
              <h3 className="s-h3">{t(`pricing.plan.${plan.id}.name`)}</h3>
              <p className="s-small">{t(`site.price.${plan.id}.for`)}</p>
              <PlanPrice plan={plan} interval="yearly" />
              <ul>
                {planFacts(plan, t, lang).map((fact) => (
                  <li key={fact.text} data-off={fact.off || undefined}>
                    {fact.text}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
        <Link href="/pricing" className="s-btn">
          {t("site.plans.more")}
        </Link>
      </div>
    </section>
  );
}
