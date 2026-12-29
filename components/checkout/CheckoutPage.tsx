"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check } from "lucide-react";
import { planFacts } from "@/components/site/pricing/plan-facts";
import { BillingToggle } from "@/components/site/pricing/PlanCards";
import { useLang } from "@/components/site/texts";
import { ApiClientError } from "@/lib/api/client";
import { hasFullPlan, MEMBERSHIP_PATH } from "@/lib/auth/post-auth-redirect";
import { fetchWebCheckoutProfile } from "@/lib/billing/web-checkout-profile";
import {
  PRICING_PLANS,
  formatPrice,
  getYearlyMonthlyEquivalent,
  getYearlyTotal,
  type BillingInterval,
  type PlanId,
} from "@/lib/marketing/pricing-plans";
import { CheckoutShell, Consent, PayButton } from "./parts";

function isPlanId(value: string | null): value is PlanId {
  return value === "essential" || value === "pro" || value === "premium";
}

type AuthState = "loading" | "guest" | "ready" | "subscribed";

/**
 * Plan, period, price and the legal tick on our side; the card goes to Creem's
 * hosted page.
 */
export function CheckoutPage() {
  const { t, lang } = useLang();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [planId, setPlanId] = useState<PlanId>(() => {
    const fromUrl = searchParams.get("plan");
    return isPlanId(fromUrl) ? fromUrl : "pro";
  });
  const [interval, setBillingInterval] = useState<BillingInterval>(() =>
    searchParams.get("interval") === "yearly" ? "yearly" : "monthly",
  );
  const [consent, setConsent] = useState(false);
  const [missing, setMissing] = useState(false);
  const [discountCode, setDiscountCode] = useState("");
  const [showDiscount, setShowDiscount] = useState(false);
  const [auth, setAuth] = useState<AuthState>("loading");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const plan = PRICING_PLANS.find((p) => p.id === planId)!;
  const yearlyTotal = getYearlyTotal(plan);
  const amount = formatPrice(interval === "monthly" ? plan.priceMonthly : yearlyTotal);

  useEffect(() => {
    let cancelled = false;
    void fetchWebCheckoutProfile().then((profile) => {
      if (cancelled) return;
      if (!profile) setAuth("guest");
      else setAuth(hasFullPlan(profile) ? "subscribed" : "ready");
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Keep the URL shareable and the sign-in round trip on the same choice.
  const path = `/checkout?plan=${planId}&interval=${interval}`;
  useEffect(() => {
    window.history.replaceState(null, "", path);
  }, [path]);

  const handleSubmit = useCallback(async () => {
    setError(null);
    if (auth === "guest") {
      router.push(`/signup?next=${encodeURIComponent(path)}`);
      return;
    }
    if (auth === "subscribed") {
      router.push(MEMBERSHIP_PATH);
      return;
    }
    if (!consent) {
      setMissing(true);
      setError(t("checkout.consent_needed"));
      return;
    }
    setSubmitting(true);
    try {
      const { startCreemCheckout } = await import("@/lib/billing/creem-checkout-client");
      void import("@/lib/events/client-beacon").then(({ postClientProductEvent }) =>
        postClientProductEvent({ name: "billing.checkout_started", properties: { plan: planId, interval } }),
      );
      await startCreemCheckout({ planId, interval, discountCode });
    } catch (err) {
      setSubmitting(false);
      if (err instanceof ApiClientError && err.code === "CONFLICT") {
        setAuth("subscribed");
        setError(t("checkout.already_subscribed"));
      } else if (err instanceof ApiClientError && err.code === "UNAUTHORIZED") {
        setAuth("guest");
      } else {
        setError(t("checkout.error"));
      }
    }
  }, [auth, consent, discountCode, interval, path, planId, router, t]);

  const payLabel =
    auth === "guest"
      ? t("checkout.signin_cta")
      : auth === "subscribed"
        ? t("checkout.manage_cta")
        : submitting
          ? t("checkout.cta_loading")
          : t("checkout.cta");

  return (
    <CheckoutShell>
      <div className="s-checkout__grid">
        <section>
          <h1 className="s-h2">{t("checkout.choose_plan")}</h1>
          <BillingToggle value={interval} onChange={setBillingInterval} />
          <div className="s-choice" role="radiogroup" aria-label={t("checkout.choose_plan")}>
            {PRICING_PLANS.map((p) => (
              <label key={p.id} data-checked={p.id === planId || undefined}>
                <input type="radio" name="plan" checked={p.id === planId} onChange={() => setPlanId(p.id)} />
                <span>
                  <b>{t(`pricing.plan.${p.id}.name`)}</b>
                  <small>{t(`site.price.${p.id}.for`)}</small>
                </span>
                <span className="s-choice__price">
                  <b>{formatPrice(interval === "monthly" ? p.priceMonthly : getYearlyMonthlyEquivalent(p))}</b>
                  <small>{t("site.price.per_month")}</small>
                </span>
              </label>
            ))}
          </div>
          <ul className="s-choice__facts" aria-live="polite">
            {planFacts(plan, t, lang)
              .filter((fact) => !fact.off)
              .map((fact) => (
                <li key={fact.text}>
                  <Check size={18} aria-hidden />
                  {fact.text}
                </li>
              ))}
          </ul>
        </section>

        <section className="s-order" aria-labelledby="order-title">
          <h2 id="order-title" className="s-h3">
            {t("site.checkout.today")}
          </h2>
          <p className="s-order__amount">{amount}</p>
          {interval === "yearly" ? (
            <p className="s-order__save">
              {t("checkout.you_save", { amount: formatPrice(plan.priceMonthly * 12 - yearlyTotal) })}
            </p>
          ) : null}
          <p>{t(interval === "yearly" ? "site.checkout.renews_year" : "site.checkout.renews_month", { price: amount })}</p>
          <p className="s-small">{t("checkout.tax_note")}</p>

          {showDiscount ? (
            <input
              className="s-order__code"
              value={discountCode}
              onChange={(event) => setDiscountCode(event.target.value.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64))}
              placeholder={t("checkout.discount_label")}
              aria-label={t("checkout.discount_label")}
            />
          ) : (
            <button type="button" className="s-link" onClick={() => setShowDiscount(true)}>
              {t("checkout.discount_toggle")}
            </button>
          )}

          {auth === "subscribed" ? null : (
            <Consent
              checked={consent}
              missing={missing}
              onChange={(checked) => {
                setConsent(checked);
                if (checked) {
                  setMissing(false);
                  setError(null);
                }
              }}
            />
          )}
          <PayButton
            label={payLabel}
            busy={submitting}
            disabled={submitting || auth === "loading"}
            error={error}
            onPay={() => void handleSubmit()}
          />
        </section>
      </div>
    </CheckoutShell>
  );
}
