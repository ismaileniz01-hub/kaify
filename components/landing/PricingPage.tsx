"use client";

import Image from "next/image";
import Link from "next/link";
import { Suspense, useCallback, useEffect, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, Crown, Gift, Minus, RefreshCcw, Shield, Sparkles, X, Zap } from "lucide-react";
import { LandingNav } from "./LandingNav";
import { LandingFooter } from "./LandingFooter";
import { PricingBillingToggle } from "./PricingBillingToggle";
import { PricingHero } from "./pricing/PricingHero";
import { PricingFinale } from "./pricing/PricingFinale";
import { RenewPanel, signInFor } from "./pricing/RenewPanel";
import { usePlanCarousel } from "./pricing/use-plan-carousel";
import { LandingMotion } from "./motion/LandingMotion";
import { InlineAlert } from "@/components/InlineAlert";
import { StepUpChallenge } from "@/components/auth/StepUpChallenge";
import { useBillingPortal } from "@/components/billing/useBillingPortal";
import { useSessionOptional } from "@/lib/session-contexts";
import { useNativeApp } from "@/lib/native/platform";
import { ProductEventBeacon } from "@/components/analytics/ProductEventBeacon";
import { openInstalledAppOrWebsite } from "@/lib/billing/native-web-checkout";
import { hasFullPlan } from "@/lib/auth/post-auth-redirect";
import { useLang } from "@/lib/lang-context";
import { TRIAL_DAYS, TRIAL_PRICE_USD } from "@/lib/billing/trial";
import {
  PAYMENT_BUYER_TERMS_URL,
  PAYMENT_PRIVACY_URL,
  REFUND_PATH,
} from "@/lib/legal/constants";
import {
  ELSEWHERE_PRICE,
  ELSEWHERE_TOTAL,
  ONE_TIME_PRICE_EUR,
  PLAN_COMPARISON,
  PRICING_PLANS,
  YEARLY_DISCOUNT_PERCENT,
  formatPrice,
  getChargedAmount,
  getDailyPrice,
  getMonthlySaving,
  getYearlyMonthlyEquivalent,
  getYearlySaving,
  type BillingInterval,
  type PlanId,
  type PricingPlan,
} from "@/lib/marketing/pricing-plans";

/** Phones open the plan row on the recommended plan. */
const POPULAR_INDEX = Math.max(0, PRICING_PLANS.findIndex((plan) => plan.popular));

/** The longest usage bar. */
const TOP_USAGE = Math.max(...PRICING_PLANS.map((plan) => plan.usage));

function FeatureValue({
  value,
  emphasize,
  includedLabel,
  excludedLabel,
}: {
  value: string | boolean;
  emphasize?: boolean;
  includedLabel: string;
  excludedLabel: string;
}) {
  if (value === true) {
    return (
      <span className="pricing-check" role="img" aria-label={includedLabel}>
        <Check className="h-4 w-4" strokeWidth={2.5} />
      </span>
    );
  }
  if (value === false) {
    return (
      <span className="pricing-dash" role="img" aria-label={excludedLabel}>
        <Minus className="h-4 w-4" />
      </span>
    );
  }
  return (
    <span className={`pp-value ${emphasize ? "pp-value--strong" : ""}`}>
      {value}
    </span>
  );
}

function PlanIcon({ id }: { id: PlanId }) {
  if (id === "premium") return <Crown className="h-5 w-5" />;
  if (id === "pro") return <Zap className="h-5 w-5" />;
  return <Sparkles className="h-5 w-5" />;
}

/** `/pricing?checkout=<plan>` (app hand-off) continues on the Creem checkout page. */
function CheckoutPlanRedirect() {
  const searchParams = useSearchParams();

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { isWebCheckoutContext, parseCheckoutPlanParam } = await import(
        "@/lib/billing/native-web-checkout"
      );
      if (cancelled || !(await isWebCheckoutContext())) return;
      const planId = parseCheckoutPlanParam(searchParams.get("checkout"));
      // Plan choice, withdrawal acknowledgement and payment live on /checkout.
      if (planId) window.location.replace(`/checkout?plan=${planId}&interval=monthly`);
    })();
    return () => {
      cancelled = true;
    };
  }, [searchParams]);

  return null;
}

function WebCheckoutReturn() {
  const searchParams = useSearchParams();
  const { t } = useLang();
  // Creem redirects back to /pricing?checkout_return=creem after payment.
  if (searchParams.get("checkout_return") !== "creem") return null;

  return (
    <div
      role="status"
      className="fixed inset-x-4 top-6 z-[10000] mx-auto max-w-md rounded-2xl border border-emerald-400/30 bg-zinc-950/95 p-5 text-center backdrop-blur-xl"
    >
      <p className="text-base font-semibold text-white">
        {t("pricing.checkout.activated")}
      </p>
      <p className="mt-1 text-sm leading-relaxed text-zinc-300">
        {t("pricing.checkout.return_hint")}
      </p>
      <div className="mt-4 flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={() => openInstalledAppOrWebsite()}
          className="inline-flex min-h-11 items-center justify-center rounded-full bg-violet-600 px-6 text-sm font-bold text-white transition hover:bg-violet-500"
        >
          {t("pricing.checkout.open_app")}
        </button>
        <Link
          href="/welcome"
          className="text-xs font-medium text-zinc-400 underline-offset-2 hover:text-white hover:underline"
        >
          {t("pricing.checkout.continue_web")}
        </Link>
      </div>
    </div>
  );
}

function PlanCheckoutButton({
  plan,
  interval,
  className,
  children,
  hasPlan,
  onManagePlan,
}: {
  plan: PricingPlan;
  interval: BillingInterval;
  className: string;
  children: ReactNode;
  hasPlan: boolean;
  onManagePlan: () => void;
}) {
  const router = useRouter();
  const session = useSessionOptional();
  const profile = session?.profile ?? null;
  const native = useNativeApp();
  const { t } = useLang();

  const handleClick = useCallback(() => {
    void (async () => {
      const { isWebCheckoutContext } = await import(
        "@/lib/billing/native-web-checkout"
      );
      if (!(await isWebCheckoutContext())) {
        const { WEB_PRICING_URL } = await import(
          "@/lib/billing/native-web-checkout"
        );
        const { openExternalUrl } = await import("@/lib/native/open-external");
        await openExternalUrl(WEB_PRICING_URL);
        return;
      }
      let userId = profile?.id ?? null;
      let subscribed = hasPlan || hasFullPlan(profile);
      if (!userId) {
        const { fetchWebCheckoutProfile } = await import(
          "@/lib/billing/web-checkout-profile"
        );
        const fetched = await fetchWebCheckoutProfile();
        if (!fetched) {
          // Renewing members have an account: sign in, then on to payment.
          const renew = new URLSearchParams(window.location.search).get("renew") === "1";
          router.push(
            renew
              ? signInFor(`/checkout?plan=${plan.id}&interval=${interval}`)
              : "/signup?next=/pricing",
          );
          return;
        }
        userId = fetched.id;
        subscribed = hasFullPlan(fetched);
      }
      if (subscribed) {
        onManagePlan();
        return;
      }
      // The branded /checkout page collects the withdrawal acknowledgement.
      void import("@/lib/events/client-beacon").then(({ postClientProductEvent }) => {
        postClientProductEvent({
          name: "acquisition.cta_clicked",
          requireConsent: true,
          properties: { page: "pricing", cta: plan.id },
        });
      });
      router.push(`/checkout?plan=${plan.id}&interval=${interval}`);
    })();
  }, [
    hasPlan,
    interval,
    onManagePlan,
    plan.id,
    profile,
    router,
  ]);

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={className}
      >
        {native
          ? t("pricing.available_on_web")
          : hasPlan
            ? t("pricing.cta.manage_plan")
            : children}
      </button>
    </>
  );
}

/**
 * A small link to the one-time payment, on the web only: payments inside the
 * phone app go through the stores.
 */
function OneTimeOfferLink() {
  const { t, lang } = useLang();
  const [web, setWeb] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void import("@/lib/billing/native-web-checkout").then(async ({ isWebCheckoutContext }) => {
      const ok = await isWebCheckoutContext();
      if (!cancelled) setWeb(ok);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  if (!web) return null;
  const price = new Intl.NumberFormat(lang, { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(
    ONE_TIME_PRICE_EUR,
  );
  return (
    <p className="mt-6 text-center">
      <Link
        href="/checkout/one-time"
        className="inline-flex items-center rounded-full border border-white/15 px-3.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-white/30 hover:text-white"
      >
        {t("pricing.one_time.button", { price })}
      </Link>
    </p>
  );
}

/**
 * The paid 3-day trial ($1.99 by card, lower limits, never renews). Web only,
 * like the lifetime order: the store apps sell through in-app purchase.
 * Hidden for members who already have a plan or the trial.
 */
function TrialOfferCard({ hidden }: { hidden: boolean }) {
  const { t } = useLang();
  const [web, setWeb] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void import("@/lib/billing/native-web-checkout").then(async ({ isWebCheckoutContext }) => {
      const ok = await isWebCheckoutContext();
      if (!cancelled) setWeb(ok);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  if (!web || hidden) return null;
  const price = formatPrice(TRIAL_PRICE_USD);
  return (
    <div className="pp-trial">
      <div className="pp-trial-copy">
        <span className="pp-trial-badge">{t("pricing.trial.badge")}</span>
        <h3 className="landing-display pp-trial-title">{t("pricing.trial.title", { days: TRIAL_DAYS, price })}</h3>
        <p className="pp-trial-body">{t("pricing.trial.body")}</p>
        <ul className="pp-trial-points">
          {(["point1", "point2", "point3", "point4"] as const).map((point) => (
            <li key={point}>
              <Check className="h-4 w-4" strokeWidth={3} aria-hidden />
              {t(`pricing.trial.${point}`)}
            </li>
          ))}
        </ul>
        <Link href="/checkout/trial" className="landing-btn landing-btn--primary landing-btn--lg">
          {t("pricing.trial.cta", { price })}
        </Link>
      </div>
      <Image src="/avatars/kai-level-1.webp" alt="" width={503} height={512} sizes="16rem" className="pp-trial-kai" />
    </div>
  );
}

export function PricingPage() {
  const [billingInterval, setBillingInterval] = useState<BillingInterval>("yearly");
  const native = useNativeApp();
  const { lang, t } = useLang();
  const session = useSessionOptional();
  const hasPlan = hasFullPlan(session?.profile);
  const {
    openPortal,
    portalLoading,
    needsStepUp,
    setNeedsStepUp,
    portalError,
  } = useBillingPortal();
  const { trackRef, active, goTo } = usePlanCarousel(PRICING_PLANS.length, POPULAR_INDEX);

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

  return (
    <div className="landing-site pp">
      <ProductEventBeacon name="acquisition.pricing_viewed" page="pricing" />
      <Suspense fallback={null}>
        <WebCheckoutReturn />
      </Suspense>
      <Suspense fallback={null}>
        <CheckoutPlanRedirect />
      </Suspense>
      <LandingNav pricingPage />
      <main>
        <PricingHero />

        <section id="plans" className="pp-plans" aria-labelledby="pp-plans-title">
          <h2 id="pp-plans-title" className="sr-only">
            {t("pricing.plans.pick")}
          </h2>
          <div className="landing-container">
            <Suspense fallback={null}>
              <RenewPanel />
            </Suspense>
            <div className="pp-controls">
              <PricingBillingToggle value={billingInterval} onChange={setBillingInterval} />
              <div className="pp-picker" role="group" aria-label={t("pricing.plans.pick")}>
                {PRICING_PLANS.map((plan, index) => (
                  <button
                    key={plan.id}
                    type="button"
                    className="pp-picker-btn"
                    data-plan={plan.id}
                    aria-pressed={index === active}
                    onClick={() => goTo(index)}
                  >
                    {t(`pricing.plan.${plan.id}.name`)}
                  </button>
                ))}
              </div>
            </div>

            {(portalError || needsStepUp) && (
              <div className="mx-auto mt-6 max-w-lg">
                {portalError ? (
                  <InlineAlert variant="error" message={portalError} />
                ) : null}
                {needsStepUp ? (
                  <div className="mt-3">
                    <StepUpChallenge
                      onCancel={() => setNeedsStepUp(false)}
                      onVerified={() => {
                        setNeedsStepUp(false);
                        void openPortal();
                      }}
                    />
                  </div>
                ) : null}
              </div>
            )}

            <div className="pricing-cards pp-cards" ref={trackRef}>
              {PRICING_PLANS.map((plan, index) => {
                const planName = t(`pricing.plan.${plan.id}.name`);
                return (
                  <div
                    key={plan.id}
                    className="pricing-plan-column"
                    data-plan-column
                    data-active={index === active}
                    data-reveal
                  >
                    <article
                      className={`pp-plan pp-plan--${plan.id}`}
                      data-popular={plan.popular ? "true" : undefined}
                      data-tilt
                      aria-labelledby={`pp-plan-${plan.id}`}
                    >
                      <span className="pp-plan-shine" aria-hidden />
                      {plan.popular && (
                        <div className="pricing-popular-badge">
                          <Zap className="h-3.5 w-3.5" aria-hidden />
                          {t("landing.pricing.most_popular")}
                        </div>
                      )}

                      <header className="pp-plan-head">
                        <span className="pp-plan-icon" aria-hidden>
                          <PlanIcon id={plan.id} />
                        </span>
                        <div>
                          <h3 id={`pp-plan-${plan.id}`} className="pp-plan-name">
                            {planName}
                          </h3>
                          <p className="pp-plan-tagline">{t(`pricing.plan.${plan.id}.tagline`)}</p>
                        </div>
                        {billingInterval === "yearly" && (
                          <span className="pricing-year-free-badge">{t("pricing.yearly_save", { percent: YEARLY_DISCOUNT_PERCENT })}</span>
                        )}
                      </header>

                      <div className="pp-price">
                        {billingInterval === "yearly" && (
                          <s className="pp-price-was" aria-hidden>
                            {formatPrice(getDailyPrice(plan, "monthly"))}
                          </s>
                        )}
                        <span key={billingInterval} className="pricing-amount pp-amount">
                          {formatPrice(getDailyPrice(plan, billingInterval))}
                        </span>
                        <span className="pp-price-unit">/ {t("pricing.unit.day")}</span>
                      </div>
                      {/* The daily price never stands alone: this is what the card is charged. */}
                      <p className="pp-charged">
                        {t(billingInterval === "monthly" ? "pricing.day.charged_month" : "pricing.day.charged_year", {
                          amount: formatPrice(getChargedAmount(plan, billingInterval)),
                        })}
                      </p>
                      <p className="pp-billed">
                        {billingInterval === "monthly"
                          ? t("pricing.day.note_month", { day: formatPrice(getDailyPrice(plan, "yearly")) })
                          : t("pricing.day.note_year", {
                              month: formatPrice(getYearlyMonthlyEquivalent(plan)),
                              save: formatPrice(getYearlySaving(plan)),
                            })}
                      </p>

                      <div className="pp-save">
                        <strong>{t("pricing.save.line", { amount: getMonthlySaving(plan, billingInterval) })}</strong>
                        <span>{t("pricing.save.note", { total: formatPrice(ELSEWHERE_TOTAL) })}</span>
                      </div>

                      <p className="pp-plan-desc">{t(`pricing.plan.${plan.id}.description`)}</p>

                      <span className="landing-magnet pp-plan-cta" data-magnetic>
                        <PlanCheckoutButton
                          plan={plan}
                          interval={billingInterval}
                          hasPlan={hasPlan}
                          onManagePlan={() => void openPortal()}
                          className={`landing-btn landing-btn--lg w-full ${
                            plan.popular ? "landing-btn--primary" : "landing-btn--ghost pp-btn-plan"
                          } ${portalLoading && hasPlan ? "opacity-70" : ""}`}
                        >
                          {plan.popular
                            ? t("pricing.cta.start_pro")
                            : t("pricing.cta.get_plan", { plan: planName })}
                        </PlanCheckoutButton>
                      </span>

                      <div className="pp-usage">
                        <span className="pp-usage-name">{t(`pricing.usage.${plan.id}`)}</span>
                        <span className="pp-usage-bar" aria-hidden>
                          <span style={{ width: `${(plan.usage / TOP_USAGE) * 100}%` }} />
                        </span>
                        <span className="pp-usage-note">{t(`pricing.usage_note.${plan.id}`)}</span>
                      </div>

                      <ul className="pp-perks">
                        {plan.perks.map((_, perkIndex) => (
                          <li key={`${plan.id}-${perkIndex}`} data-lead={perkIndex === 0 && plan.id !== "essential"}>
                            <span className="pp-perk-check" aria-hidden>
                              <Check className="h-3.5 w-3.5" strokeWidth={3} />
                            </span>
                            <span>{t(`pricing.plan.${plan.id}.perk.${perkIndex}`)}</span>
                          </li>
                        ))}
                        {plan.missing.map((_, index) => (
                          <li key={`${plan.id}-missing-${index}`} className="pp-missing">
                            <span className="pp-missing-mark" role="img" aria-label={t("pricing.not_included")}>
                              <X className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
                            </span>
                            <span>{t(`pricing.plan.${plan.id}.missing.${index}`)}</span>
                          </li>
                        ))}
                      </ul>
                    </article>
                  </div>
                );
              })}
            </div>

            <p className="pp-region pp-region--center">{t("pricing.day.explain")}</p>
            <p className="pp-region pp-region--center">
              {t("pricing.save.explain", {
                calories: formatPrice(ELSEWHERE_PRICE.calories),
                workout: formatPrice(ELSEWHERE_PRICE.workout),
                body: formatPrice(ELSEWHERE_PRICE.body),
                habit: formatPrice(ELSEWHERE_PRICE.habit),
                coach: formatPrice(ELSEWHERE_PRICE.coach),
              })}
            </p>

            <TrialOfferCard hidden={hasPlan || session?.profile?.tier === "trial"} />

            <OneTimeOfferLink />

            <ul className="pp-trust pp-trust--row" data-reveal>
              <li>
                <Shield className="h-4 w-4" aria-hidden />
                {t("pricing.hero.secure_checkout")}
              </li>
              <li>
                <RefreshCcw className="h-4 w-4" aria-hidden />
                {t("pricing.trust.cancel")}
              </li>
              <li>
                <Gift className="h-4 w-4" aria-hidden />
                {t("pricing.yearly")} · {t("pricing.yearly_save", { percent: YEARLY_DISCOUNT_PERCENT })}
              </li>
              <li>
                <Sparkles className="h-4 w-4" aria-hidden />
                {t("pricing.hero.includes_kai")}
              </li>
            </ul>

            <div className="pp-legal" data-reveal>
              <p>{t("pricing.legal_disclosure")}</p>
              <p className="pp-legal-warning">{t("pricing.health_warning_short")}</p>
              <p className="pp-legal-links">
                <a href={PAYMENT_BUYER_TERMS_URL} target="_blank" rel="noopener noreferrer">
                  {t("pricing.payment_buyer_terms")}
                </a>
                <a href={REFUND_PATH} target="_blank" rel="noopener noreferrer">
                  {t("legal.refund")}
                </a>
                <a href={PAYMENT_PRIVACY_URL} target="_blank" rel="noopener noreferrer">
                  {t("pricing.payment_privacy")}
                </a>
                <Link href="/terms">{t("legal.terms")}</Link>
                <Link href="/disclaimer">{t("legal.disclaimer")}</Link>
              </p>
            </div>
          </div>
        </section>

        <section id="compare" className="home-section pp-compare" aria-labelledby="pp-compare-title">
          <div className="landing-container">
            <header className="home-head home-head--center" data-reveal>
              <h2 id="pp-compare-title" className="landing-display home-h2">
                {t("pricing.comparison.title")}
              </h2>
              <p className="landing-lead">{t("pricing.comparison.description")}</p>
            </header>

            <div data-reveal>
              {/* K-128: a scrollable region keyboard users can focus and scroll. */}
              <div
                className="pricing-table-wrap"
                role="region"
                aria-label={t("pricing.comparison.title")}
                tabIndex={0}
              >
                <table className="pricing-table">
                  <thead>
                    <tr>
                      <th scope="col">{t("pricing.comparison.feature")}</th>
                      <th scope="col">{t("pricing.plan.essential.name")}</th>
                      <th scope="col" className="pricing-th-popular">
                        {t("pricing.plan.pro.name")}
                        <span className="pricing-th-badge">
                          {t("pricing.comparison.popular")}
                        </span>
                      </th>
                      <th scope="col">{t("pricing.plan.premium.name")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {PLAN_COMPARISON.map((row, rowIndex) => (
                      <tr
                        key={row.label}
                        className={row.highlight ? "pricing-row--highlight" : undefined}
                        data-row
                      >
                        <th scope="row">
                          {t(`pricing.comparison.row.${rowIndex}.label`)}
                        </th>
                        <td>
                          <FeatureValue
                            value={
                              typeof row.essential === "string"
                                ? t(`pricing.comparison.row.${rowIndex}.essential`)
                                : row.essential
                            }
                            includedLabel={t("pricing.included")}
                            excludedLabel={t("pricing.not_included")}
                          />
                        </td>
                        <td className="pricing-td-popular">
                          <FeatureValue
                            value={
                              typeof row.pro === "string"
                                ? t(`pricing.comparison.row.${rowIndex}.pro`)
                                : row.pro
                            }
                            emphasize
                            includedLabel={t("pricing.included")}
                            excludedLabel={t("pricing.not_included")}
                          />
                        </td>
                        <td>
                          <FeatureValue
                            value={
                              typeof row.premium === "string"
                                ? t(`pricing.comparison.row.${rowIndex}.premium`)
                                : row.premium
                            }
                            emphasize
                            includedLabel={t("pricing.included")}
                            excludedLabel={t("pricing.not_included")}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="pp-region pp-region--center">{t("limit.week_rule")}</p>
              <p className="pp-region pp-region--center">{t("pricing.depends_on_region")}</p>
            </div>
          </div>
        </section>

        <PricingFinale
          disclaimer={t("pricing.final.disclaimer", {
            interval:
              billingInterval === "yearly"
                ? t("pricing.yearly").toLocaleLowerCase(lang)
                : t("pricing.monthly").toLocaleLowerCase(lang),
          })}
        />
      </main>
      <LandingFooter />
      <LandingMotion />
    </div>
  );
}
