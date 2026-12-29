"use client";

import Link from "next/link";
import { Suspense } from "react";
import { Check } from "lucide-react";
import { ProductEventBeacon } from "@/components/analytics/ProductEventBeacon";
import { TRIAL_DAYS, TRIAL_PRICE_USD } from "@/lib/billing/trial";
import { PAYMENT_BUYER_TERMS_URL, PAYMENT_PRIVACY_URL, SUPPORT_EMAIL } from "@/lib/legal/constants";
import { ONE_TIME_PRICE_EUR, formatPrice } from "@/lib/marketing/pricing-plans";
import { useNativeApp } from "@/lib/native/platform";
import { QuestionList } from "../QuestionList";
import { SiteFooter } from "../SiteFooter";
import { SiteNav } from "../SiteNav";
import { useLang } from "../texts";
import { CheckoutPlanRedirect, WebCheckoutReturn, useIsWebCheckout } from "./checkout-flow";
import { CostChart } from "./CostChart";
import { PlanCards } from "./PlanCards";
import { PlanTable } from "./PlanTable";
import { RenewPanel } from "./RenewPanel";

export function PricingPage() {
  const { t } = useLang();
  const native = useNativeApp();

  // Defense in depth: middleware and NativeAppEntry send the store app to
  // /login. Browsers get the full page in the server HTML (K-083): only a
  // confirmed native shell hides prices and the external purchase CTA.
  if (native === true) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-black">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/15 border-t-purple-400" />
      </div>
    );
  }

  const trial = { days: TRIAL_DAYS, trial: formatPrice(TRIAL_PRICE_USD) };

  return (
    <div className="site">
      <ProductEventBeacon name="acquisition.pricing_viewed" page="pricing" />
      <Suspense fallback={null}>
        <WebCheckoutReturn />
        <CheckoutPlanRedirect />
      </Suspense>
      <SiteNav page="pricing" />

      <main id="main-content" tabIndex={-1}>
        <section className="s-pricing">
          <div className="s-wrap">
            <header className="s-pricing__head">
              <h1 className="s-h1">{t("site.price.title")}</h1>
              <p className="s-lead">{t("site.price.body")}</p>
            </header>
            <Suspense fallback={null}>
              <RenewPanel />
            </Suspense>
            <PlanCards />
          </div>
        </section>

        <section className="s-section s-every">
          <div className="s-wrap">
            <h2 className="s-h2">{t("site.price.all.title")}</h2>
            <ul>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((item) => (
                <li key={item}>
                  <Check size={20} aria-hidden />
                  {t(`site.price.all.${item}`)}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <CostChart />
        <PlanTable />

        <section id="questions" className="s-section">
          <div className="s-wrap s-questions__grid">
            <div>
              <h2 className="s-h2">{t("site.price.faq.title")}</h2>
              <Link href="/help" className="s-link">
                {t("site.faq.more")}
              </Link>
            </div>
            <QuestionList
              items={[1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({
                id: `payment-${n}`,
                q: t(`site.price.faq.${n}.q`),
                a: t(`site.price.faq.${n}.a`, trial),
              }))}
            />
          </div>
        </section>

        <section className="s-section s-ask">
          <div className="s-wrap s-ask__grid">
            <div>
              <h2 className="s-h2">{t("site.price.final.title")}</h2>
              <p className="s-lead">{t("site.price.final.body")}</p>
              <a href={`mailto:${SUPPORT_EMAIL}`} className="s-btn">
                {t("site.price.final.cta")}
              </a>
            </div>
            <Lifetime />
          </div>
          <div className="s-wrap s-terms">
            <p>{t("pricing.legal_disclosure")}</p>
            <p>{t("pricing.health_warning_short")}</p>
            <p className="s-terms__links">
              <Link href="/terms">{t("legal.terms")}</Link>
              <Link href="/refund">{t("legal.refund")}</Link>
              <Link href="/disclaimer">{t("legal.disclaimer")}</Link>
              <a href={PAYMENT_BUYER_TERMS_URL} target="_blank" rel="noopener noreferrer">
                {t("pricing.payment_buyer_terms")}
              </a>
              <a href={PAYMENT_PRIVACY_URL} target="_blank" rel="noopener noreferrer">
                {t("pricing.payment_privacy")}
              </a>
            </p>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

/** One payment for good. On the website only, like every order by card. */
function Lifetime() {
  const { t, lang } = useLang();
  if (!useIsWebCheckout()) return null;
  const price = new Intl.NumberFormat(lang, {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(ONE_TIME_PRICE_EUR);
  return (
    <div className="s-lifetime">
      <h2 className="s-h3">{t("site.price.lifetime.title")}</h2>
      <p>{t("site.price.lifetime.body")}</p>
      <strong>{price}</strong>
      <Link href="/checkout/one-time" className="s-link">
        {t("checkout.one_time.title")}
      </Link>
    </div>
  );
}
