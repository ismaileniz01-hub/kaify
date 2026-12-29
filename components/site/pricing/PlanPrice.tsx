"use client";

import { LAUNCH_OFFER } from "@/lib/marketing/launch-offer";
import {
  YEARLY_DISCOUNT,
  formatPrice,
  getYearlyMonthlyEquivalent,
  getYearlyTotal,
  type BillingInterval,
  type PricingPlan,
} from "@/lib/marketing/pricing-plans";
import { useLang } from "../texts";

/**
 * The price of a plan. With yearly billing the crossed-out price is the one
 * the same plan costs with monthly billing, which anyone can choose today.
 */
export function PlanPrice({ plan, interval }: { plan: PricingPlan; interval: BillingInterval }) {
  const { t, lang } = useLang();
  const monthly = formatPrice(plan.priceMonthly);
  const yearly = formatPrice(getYearlyMonthlyEquivalent(plan));
  const total = getYearlyTotal(plan);
  const less = new Intl.NumberFormat(lang, { style: "percent", signDisplay: "always" }).format(-YEARLY_DISCOUNT);

  return (
    <div className="s-price">
      {interval === "yearly" ? (
        <p className="s-price__was">
          <s aria-hidden>{monthly}</s>
          <span className="sr-only">{t("site.price.was", { price: monthly })}</span>
          <em>{less}</em>
        </p>
      ) : null}
      <p className="s-price__now">
        <b>{interval === "yearly" ? yearly : monthly}</b> <span>{t("site.price.per_month")}</span>
      </p>
      <p className="s-price__line">
        {interval === "yearly"
          ? t("site.price.yearly_line", { total: formatPrice(total), save: formatPrice(plan.priceMonthly * 12 - total) })
          : t("site.price.monthly_line", { price: yearly })}
      </p>
      {LAUNCH_OFFER ? (
        <p className="s-price__line">
          {t("site.price.launch", {
            date: new Date(`${LAUNCH_OFFER.until}T12:00:00Z`).toLocaleDateString(lang, { day: "numeric", month: "long" }),
            price: formatPrice(LAUNCH_OFFER.after[plan.id]),
          })}
        </p>
      ) : null}
    </div>
  );
}
