"use client";

import { useEffect, useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import {
  formatPrice,
  formatSavings,
  getDisplayPrice,
  getElsewhereStackItems,
  getPlanSavings,
  getYearlyTotal,
  YEARLY_DISCOUNT_PERCENT,
  type BillingInterval,
  type PricingPlan,
} from "@/lib/marketing/pricing-plans";
import { useLang } from "@/lib/lang-context";

type Props = {
  plan: PricingPlan;
  interval: BillingInterval;
};

/**
 * The receipt under each plan: what the same help costs when hired
 * separately, then the plan. The saving is always visible; the itemised
 * receipt opens on demand on phones and starts open on wide screens, where
 * there is room for it.
 */
export function PlanSavingsCard({ plan, interval }: Props) {
  const { t } = useLang();
  const bodyId = useId();
  const [open, setOpen] = useState(false);
  const savings = getPlanSavings(plan);
  const display = getDisplayPrice(plan, interval);
  const stackItems = getElsewhereStackItems(plan.id);
  const showYearlySavings = interval === "yearly";

  useEffect(() => {
    if (window.matchMedia("(min-width: 1024px)").matches) setOpen(true);
  }, []);

  return (
    <div className="pricing-savings-card" data-open={open}>
      <button
        type="button"
        className="pricing-savings-card__toggle"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="pricing-savings-card__save">
          <span className="pricing-savings-card__save-label">{t("landing.value.save_up_to")}</span>
          <strong>
            {formatSavings(savings.monthlyVsElsewhere)}/{t("pricing.unit.month")}
          </strong>
          <span className="pricing-savings-card__save-year">
            {formatSavings(savings.yearlyVsElsewhere)}/{t("pricing.unit.year")}
          </span>
        </span>
        <ChevronDown className="pricing-savings-card__chevron h-4 w-4" aria-hidden />
      </button>

      <div id={bodyId} className="pricing-savings-card__body" hidden={!open}>
        <p className="pricing-savings-card__eyebrow">{t("landing.value.eyebrow")}</p>
        <p className="pricing-savings-card__title">
          {t("pricing.savings.title", {
            plan: t(`pricing.plan.${plan.id}.name`),
          })}
        </p>

        <div className="pricing-savings-card__stack">
          {stackItems.map((item, index) => (
            <div key={`${plan.id}-${index}`} className="pricing-savings-card__stack-row">
              <div className="pricing-savings-card__stack-label">
                <span aria-hidden>{item.icon}</span>
                <span>{t(`pricing.elsewhere.${plan.id}.${index}`)}</span>
              </div>
              <span className="pricing-savings-card__stack-price">{item.priceLabel}</span>
            </div>
          ))}
        </div>

        <div className="pricing-savings-card__winner">
          <div>
            <p className="pricing-savings-card__winner-name">
              Kaify Ai {t(`pricing.plan.${plan.id}.name`)}
            </p>
            <p className="pricing-savings-card__winner-sub">{t("pricing.savings.all_in_one")}</p>
          </div>
          <p className="pricing-savings-card__winner-price">
            {formatPrice(display.amount)}
            <span>/{t("pricing.unit.month")}</span>
          </p>
        </div>

        <p className="pricing-savings-card__billed">{t("pricing.depends_on_region")}</p>
        {showYearlySavings && (
          <p className="pricing-savings-card__billed">
            {t("pricing.billed_yearly_note", {
              amount: formatPrice(getYearlyTotal(plan)),
              percent: YEARLY_DISCOUNT_PERCENT,
            })}
          </p>
        )}
      </div>
    </div>
  );
}
