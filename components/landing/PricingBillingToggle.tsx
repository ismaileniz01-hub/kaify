"use client";

import { YEARLY_DISCOUNT_PERCENT, type BillingInterval } from "@/lib/marketing/pricing-plans";
import { useLang } from "@/lib/lang-context";

type Props = {
  value: BillingInterval;
  onChange: (interval: BillingInterval) => void;
};

/** Two equal halves and a pill that slides to the chosen one; the yearly gift floats above. */
export function PricingBillingToggle({ value, onChange }: Props) {
  const { t } = useLang();

  return (
    <div
      className="pricing-billing-toggle"
      role="group"
      aria-label={t("pricing.billing_period")}
      data-value={value}
    >
      <span className="pricing-billing-toggle__pill" aria-hidden />
      <button
        type="button"
        className={`pricing-billing-toggle__btn ${
          value === "monthly" ? "pricing-billing-toggle__btn--active" : ""
        }`}
        onClick={() => onChange("monthly")}
        aria-pressed={value === "monthly"}
      >
        {t("pricing.monthly")}
      </button>
      <button
        type="button"
        className={`pricing-billing-toggle__btn ${
          value === "yearly" ? "pricing-billing-toggle__btn--active" : ""
        }`}
        onClick={() => onChange("yearly")}
        aria-pressed={value === "yearly"}
      >
        {t("pricing.yearly")}
        <span className="pricing-billing-toggle__badge">
          {t("pricing.yearly_save", { percent: YEARLY_DISCOUNT_PERCENT })}
        </span>
      </button>
    </div>
  );
}
