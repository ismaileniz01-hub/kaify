"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, CreditCard, Minus, Receipt, RefreshCw, Undo2 } from "lucide-react";
import { TRIAL_DAYS, TRIAL_PRICE_USD } from "@/lib/billing/trial";
import {
  PRICING_PLANS,
  YEARLY_DISCOUNT_PERCENT,
  formatPrice,
  type BillingInterval,
} from "@/lib/marketing/pricing-plans";
import { useLang } from "../texts";
import { PlanButton, useIsWebCheckout } from "./checkout-flow";
import { planFacts } from "./plan-facts";
import { PlanPrice } from "./PlanPrice";

const TRUST = [
  ["cancel", Undo2],
  ["switch", RefreshCw],
  ["pay", CreditCard],
  ["tax", Receipt],
] as const;

export function BillingToggle({
  value,
  onChange,
}: {
  value: BillingInterval;
  onChange: (interval: BillingInterval) => void;
}) {
  const { t } = useLang();
  return (
    <div className="s-toggle" role="group" aria-label={t("site.price.toggle")} data-value={value}>
      <button type="button" aria-pressed={value === "yearly"} onClick={() => onChange("yearly")}>
        {t("pricing.yearly")} <small>{t("site.price.toggle_save", { percent: YEARLY_DISCOUNT_PERCENT })}</small>
      </button>
      <button type="button" aria-pressed={value === "monthly"} onClick={() => onChange("monthly")}>
        {t("pricing.monthly")}
      </button>
    </div>
  );
}

export function PlanCards() {
  const { t, lang } = useLang();
  const [interval, setInterval] = useState<BillingInterval>("yearly");

  return (
    <div className="s-cards">
      <BillingToggle value={interval} onChange={setInterval} />

      <ul className="s-cards__row">
        {PRICING_PLANS.map((plan) => (
          <li key={plan.id} className="s-card" data-recommended={plan.recommended}>
            <div className="s-card__head">
              <h2 className="s-h3">{t(`pricing.plan.${plan.id}.name`)}</h2>
              {plan.recommended ? <span className="s-card__tag">{t("site.price.recommended")}</span> : null}
            </div>
            <p className="s-card__for">{t(`site.price.${plan.id}.for`)}</p>
            <PlanPrice plan={plan} interval={interval} />
            <PlanButton planId={plan.id} interval={interval} />
            <ul>
              {planFacts(plan, t, lang).map((fact) => (
                <li key={fact.text} data-off={fact.off}>
                  {fact.off ? <Minus size={18} aria-hidden /> : <Check size={18} aria-hidden />}
                  {fact.text}
                </li>
              ))}
              {plan.id === "premium" ? (
                <li>
                  <Check size={18} aria-hidden />
                  {t("site.price.f.support")}
                </li>
              ) : null}
            </ul>
          </li>
        ))}
      </ul>
      <p className="s-small">{t("site.price.estimate")}</p>

      <TrialStrip />

      <ul className="s-trust">
        {TRUST.map(([key, Icon]) => (
          <li key={key}>
            <Icon size={20} strokeWidth={1.75} aria-hidden />
            {t(`site.price.trust.${key}`)}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The paid trial. On the website only, like every order by card. */
function TrialStrip() {
  const { t, lang } = useLang();
  if (!useIsWebCheckout()) return null;
  const price = formatPrice(TRIAL_PRICE_USD);
  return (
    <section className="s-trial">
      <div>
        <h2 className="s-h3">{t("pricing.trial.title", { days: TRIAL_DAYS, price })}</h2>
        <p>{t("site.price.trial.body", { days: TRIAL_DAYS.toLocaleString(lang) })}</p>
      </div>
      <Link href="/checkout/trial" className="s-btn s-btn--quiet">
        {t("site.price.trial.cta", { price })}
      </Link>
    </section>
  );
}
