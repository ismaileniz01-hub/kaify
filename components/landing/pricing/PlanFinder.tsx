"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import { TRIAL_DAYS, TRIAL_PRICE_USD } from "@/lib/billing/trial";
import { useLang } from "@/lib/lang-context";
import { matchPlan, type PlanNeeds } from "@/lib/marketing/plan-match";
import {
  PLAN_LIMITS,
  formatPrice,
  getChargedAmount,
  getDailyPrice,
  getElsewhereTotal,
  getMonthlySaving,
  getYearlyMonthlyEquivalent,
  type BillingInterval,
  type PricingPlan,
} from "@/lib/marketing/pricing-plans";

const QUESTIONS = [
  { key: "meals", values: [2, 3, 5] },
  { key: "body", values: [1, 2, 3] },
  { key: "usage", values: [1, 2.5, 4] },
  { key: "team", values: [true, false] },
] as const;

const FIRST_ANSWERS: PlanNeeds = { meals: 3, body: 1, usage: 1, team: true };

/** Four quick answers, then the lowest plan that covers them and what it costs. */
export function PlanFinder({
  interval,
  showTrial,
  action,
}: {
  interval: BillingInterval;
  showTrial: boolean;
  /** The buy button of the plan that was found. */
  action: (plan: PricingPlan) => ReactNode;
}) {
  const { t } = useLang();
  const [needs, setNeeds] = useState<PlanNeeds>(FIRST_ANSWERS);
  const plan = matchPlan(needs);
  const limits = PLAN_LIMITS[plan.id];
  const elsewhere = getElsewhereTotal(plan);
  const month = interval === "monthly" ? plan.priceMonthly : getYearlyMonthlyEquivalent(plan);
  const reasons = [
    t("pricing.finder.fit.meals", { count: limits.meals }),
    t("pricing.finder.fit.body", { count: limits.body }),
    t(`pricing.usage.${plan.id}`),
    limits.team ? t("pricing.finder.fit.team") : t("pricing.finder.fit.coaches"),
  ];

  return (
    <div className="pp-finder" data-reveal>
      <div className="pp-finder-questions">
        {QUESTIONS.map((question) => (
          <fieldset key={question.key} className="pp-finder-question">
            <legend>{t(`pricing.finder.${question.key}`)}</legend>
            <div className="pp-finder-options">
              {question.values.map((value, index) => (
                <label key={index} className="pp-finder-option">
                  <input
                    type="radio"
                    name={`finder-${question.key}`}
                    checked={needs[question.key] === value}
                    onChange={() => setNeeds((current) => ({ ...current, [question.key]: value }))}
                  />
                  <span>{t(`pricing.finder.${question.key}.${index}`)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>

      <div className="pp-finder-result" data-plan={plan.id}>
        <div aria-live="polite">
          <p className="pp-finder-label">{t("pricing.finder.result")}</p>
          <h3 key={plan.id} className="pp-finder-name">
            {t(`pricing.plan.${plan.id}.name`)}
          </h3>
          <p className="pp-finder-price">
            <strong>{formatPrice(getDailyPrice(plan, interval))}</strong> / {t("pricing.unit.day")}
          </p>
          <p className="pp-finder-charged">
            {t(interval === "monthly" ? "pricing.day.charged_month" : "pricing.day.charged_year", {
              amount: formatPrice(getChargedAmount(plan, interval)),
            })}
          </p>
        </div>

        <ul className="pp-finder-fit">
          {reasons.map((reason) => (
            <li key={reason}>
              <Check className="h-4 w-4" strokeWidth={3} aria-hidden />
              {reason}
            </li>
          ))}
        </ul>

        <div className="pp-finder-bars">
          <p>
            <span>{t("pricing.finder.separate")}</span>
            <b>{t("pricing.finder.per_month", { amount: formatPrice(elsewhere) })}</b>
          </p>
          <span className="pp-finder-bar pp-finder-bar--other" aria-hidden />
          <p>
            <span>Kaify Ai {t(`pricing.plan.${plan.id}.name`)}</span>
            <b>{t("pricing.finder.per_month", { amount: formatPrice(month) })}</b>
          </p>
          <span className="pp-finder-bar" aria-hidden>
            <span style={{ width: `${(month / elsewhere) * 100}%` }} />
          </span>
          <p className="pp-finder-keep">{t("pricing.save.line", { amount: getMonthlySaving(plan, interval) })}</p>
        </div>

        {action(plan)}
        {showTrial ? (
          <Link href="/checkout/trial" className="pp-finder-trial">
            {t("pricing.finder.trial", { days: TRIAL_DAYS, price: formatPrice(TRIAL_PRICE_USD) })}
          </Link>
        ) : null}
      </div>
    </div>
  );
}
