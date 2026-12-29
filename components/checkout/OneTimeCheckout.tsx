"use client";

import { useLang } from "@/components/site/texts";
import { ONE_TIME_PRICE_EUR } from "@/lib/marketing/pricing-plans";
import { SingleOrder } from "./SingleOrder";

const start = async () => {
  const { startCreemOneTimeCheckout } = await import("@/lib/billing/creem-checkout-client");
  await startCreemOneTimeCheckout();
};

/** The one-time payment offered beside the plans: Premium for life. */
export function OneTimeCheckout() {
  const { t, lang } = useLang();
  return (
    <SingleOrder
      path="/checkout/one-time"
      title={t("checkout.one_time.title")}
      price={new Intl.NumberFormat(lang, {
        style: "currency",
        currency: "EUR",
        maximumFractionDigits: 0,
      }).format(ONE_TIME_PRICE_EUR)}
      note={t("checkout.one_time.note")}
      payLabel={t("checkout.one_time.cta")}
      start={start}
    />
  );
}
