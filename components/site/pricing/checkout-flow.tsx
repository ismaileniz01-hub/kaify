"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { hasFullPlan, MEMBERSHIP_PATH } from "@/lib/auth/post-auth-redirect";
import { openInstalledAppOrWebsite } from "@/lib/billing/native-web-checkout";
import type { BillingInterval, PlanId } from "@/lib/marketing/pricing-plans";
import { useNativeApp } from "@/lib/native/platform";
import { useSessionOptional } from "@/lib/session-contexts";
import { useLang } from "../texts";
import { signInFor } from "./RenewPanel";

/** True on the website only: the phone app sells through the stores. */
export function useIsWebCheckout(): boolean {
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
  return web;
}

/** `/pricing?checkout=<plan>` (app hand-off) continues on the checkout page. */
export function CheckoutPlanRedirect() {
  const searchParams = useSearchParams();

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { isWebCheckoutContext, parseCheckoutPlanParam } = await import("@/lib/billing/native-web-checkout");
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

/** Creem sends the buyer back to /pricing?checkout_return=creem after payment. */
export function WebCheckoutReturn() {
  const searchParams = useSearchParams();
  const { t } = useLang();
  if (searchParams.get("checkout_return") !== "creem") return null;

  return (
    <div role="status" className="s-paid">
      <strong>{t("pricing.checkout.activated")}</strong>
      <p>{t("pricing.checkout.return_hint")}</p>
      <div>
        <button type="button" className="s-btn s-btn--small" onClick={() => openInstalledAppOrWebsite()}>
          {t("pricing.checkout.open_app")}
        </button>
        <Link href="/welcome" className="s-link">
          {t("pricing.checkout.continue_web")}
        </Link>
      </div>
    </div>
  );
}

/**
 * Where the button of a plan leads: members to their membership, visitors to
 * the sign-up (or sign-in, when they renew), everyone else to the checkout.
 */
export function PlanButton({ planId, interval }: { planId: PlanId; interval: BillingInterval }) {
  const router = useRouter();
  const profile = useSessionOptional()?.profile ?? null;
  const member = hasFullPlan(profile);
  const native = useNativeApp();
  const { t } = useLang();

  const choose = async () => {
    const { isWebCheckoutContext, WEB_PRICING_URL } = await import("@/lib/billing/native-web-checkout");
    if (!(await isWebCheckoutContext())) {
      const { openExternalUrl } = await import("@/lib/native/open-external");
      await openExternalUrl(WEB_PRICING_URL);
      return;
    }
    const checkout = `/checkout?plan=${planId}&interval=${interval}`;
    let buyer = profile;
    if (!buyer) {
      const { fetchWebCheckoutProfile } = await import("@/lib/billing/web-checkout-profile");
      buyer = (await fetchWebCheckoutProfile()) as typeof profile;
    }
    if (!buyer) {
      // Renewing members have an account: sign in, then on to payment.
      const renew = new URLSearchParams(window.location.search).get("renew") === "1";
      router.push(renew ? signInFor(checkout) : `/signup?next=${encodeURIComponent(checkout)}`);
      return;
    }
    if (hasFullPlan(buyer)) {
      router.push(MEMBERSHIP_PATH);
      return;
    }
    void import("@/lib/events/client-beacon").then(({ postClientProductEvent }) => {
      postClientProductEvent({
        name: "acquisition.cta_clicked",
        requireConsent: true,
        properties: { page: "pricing", cta: planId },
      });
    });
    router.push(checkout);
  };

  return (
    <button type="button" className="s-btn" onClick={() => void choose()}>
      {native
        ? t("pricing.available_on_web")
        : member
          ? t("pricing.cta.manage_plan")
          : t("site.price.cta", { plan: t(`pricing.plan.${planId}.name`) })}
    </button>
  );
}
