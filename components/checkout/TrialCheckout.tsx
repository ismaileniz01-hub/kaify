"use client";

import { useLang } from "@/components/site/texts";
import { TRIAL_DAYS, TRIAL_PRICE_USD } from "@/lib/billing/trial";
import { formatPrice } from "@/lib/marketing/pricing-plans";
import { SingleOrder } from "./SingleOrder";

const start = async () => {
  const { startCreemTrialCheckout } = await import("@/lib/billing/creem-checkout-client");
  await startCreemTrialCheckout();
};

/** The paid 3-day trial ($1.99 by card, lower limits, never renews). */
export function TrialCheckout() {
  const { t } = useLang();
  return (
    <SingleOrder
      path="/checkout/trial"
      title={t("checkout.trial.title", { days: TRIAL_DAYS })}
      price={formatPrice(TRIAL_PRICE_USD)}
      note={t("site.price.trial.body")}
      payLabel={t("checkout.trial.cta")}
      refused={t("checkout.trial.used")}
      start={start}
    />
  );
}
