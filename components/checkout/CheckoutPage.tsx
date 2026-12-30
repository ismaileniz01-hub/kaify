"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Check, Lock } from "lucide-react";
import { useLang } from "@/lib/lang-context";
import { ApiClientError } from "@/lib/api/client";
import { fetchWebCheckoutProfile } from "@/lib/billing/web-checkout-profile";
import { hasFullPlan, MEMBERSHIP_PATH } from "@/lib/auth/post-auth-redirect";
import { REFUND_PATH, TERMS_PATH } from "@/lib/legal/constants";
import { LegalNoticeLinks } from "@/components/consent/LegalNoticeLinks";
import {
  PRICING_PLANS,
  YEARLY_DISCOUNT_PERCENT,
  formatPrice,
  getYearlyTotal,
  type BillingInterval,
  type PlanId,
} from "@/lib/marketing/pricing-plans";
import { COACH_ROSTER } from "@/components/landing/coach-roster";
import { publicAssetUrl } from "@/lib/public-asset-url";
import styles from "./checkout.module.css";
import { CHECKOUT_GRID, CheckoutHeader, CheckoutIntro } from "./CheckoutTop";

const KAI_BY_PLAN: Record<PlanId, string> = {
  essential: "/avatars/kai-level-2.webp",
  pro: "/avatars/kai-level-3.webp",
  premium: "/avatars/kai-level-4.webp",
};

/** Kai stands in the middle, the other three around him. */
const COACHES = COACH_ROSTER.filter((coach) => coach.id !== "kai");

function isPlanId(value: string | null): value is PlanId {
  return value === "essential" || value === "pro" || value === "premium";
}

type AuthState = "loading" | "guest" | "ready" | "subscribed";

export function CheckoutPage() {
  const { t } = useLang();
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
  const [nudge, setNudge] = useState(false);
  const [discountCode, setDiscountCode] = useState("");
  const [showDiscount, setShowDiscount] = useState(false);
  const [auth, setAuth] = useState<AuthState>("loading");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const plan = useMemo(() => PRICING_PLANS.find((p) => p.id === planId)!, [planId]);
  const yearlyTotal = getYearlyTotal(plan);
  const amount = interval === "monthly" ? plan.priceMonthly : yearlyTotal;
  const saving = plan.priceMonthly * 12 - yearlyTotal;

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
  useEffect(() => {
    window.history.replaceState(null, "", `/checkout?plan=${planId}&interval=${interval}`);
  }, [planId, interval]);

  const nextPath = `/checkout?plan=${planId}&interval=${interval}`;

  const handleSubmit = useCallback(async () => {
    setError(null);
    if (auth === "guest") {
      router.push(`/signup?next=${encodeURIComponent(nextPath)}`);
      return;
    }
    if (auth === "subscribed") {
      router.push(MEMBERSHIP_PATH);
      return;
    }
    if (!consent) {
      setNudge(true);
      window.setTimeout(() => setNudge(false), 600);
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
  }, [auth, consent, discountCode, interval, nextPath, planId, router, t]);

  const ctaLabel =
    auth === "guest"
      ? t("checkout.signin_cta")
      : auth === "subscribed"
        ? t("checkout.manage_cta")
        : submitting
          ? t("checkout.cta_loading")
          : t("checkout.cta");

  return (
    <div className={styles.page}>
      <CheckoutHeader />

      <main className={CHECKOUT_GRID}>
        {/* ---------- Left: Kai and the team ---------- */}
        <CheckoutIntro>
          <div key={planId} className={`${styles.kai} ${styles.kaiSwap}`}>
            <Image
              src={KAI_BY_PLAN[planId]}
              alt={t("checkout.kai_alt")}
              fill
              sizes="(max-width: 1024px) 80vw, 440px"
              className="object-contain"
              priority
            />
          </div>
          {COACHES.map((coach) => (
            <div key={coach.id} className={`${styles.coach} ${styles[coach.id]}`}>
              <span className="home-face" style={{ "--coach": coach.color } as React.CSSProperties}>
                <Image src={publicAssetUrl(coach.face)} alt="" width={96} height={96} style={{ objectPosition: coach.facePosition }} />
              </span>
              <span><b>{coach.name}</b> {t(`checkout.coach.${coach.id}`)}</span>
            </div>
          ))}
        </CheckoutIntro>

        {/* ---------- Right: order ---------- */}
        <section className="flex items-start">
          <div className={`${styles.card} w-full`}>
            <div className={`${styles.cardInner} p-5 sm:p-7`}>
              <h2 className="text-lg font-semibold text-white">
                {t("checkout.choose_plan")}
              </h2>

              <div className="mt-4 grid gap-2.5" role="radiogroup" aria-label={t("checkout.choose_plan")}>
                {PRICING_PLANS.map((p) => {
                  const active = p.id === planId;
                  const shown = interval === "monthly" ? p.priceMonthly : getYearlyTotal(p);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setPlanId(p.id)}
                      className={`${styles.planOption} ${active ? styles.planActive : ""} flex items-center justify-between rounded-2xl px-4 py-3.5 text-left`}
                    >
                      <span className="flex items-center gap-3">
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                            active ? "border-purple-300 bg-purple-500" : "border-white/25"
                          }`}
                        >
                          {active ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
                        </span>
                        <span>
                          <span className="flex items-center gap-2 text-sm font-bold">
                            {t(`pricing.plan.${p.id}.name`)}
                            {p.popular ? (
                              <span className="text-xs font-semibold text-purple-300">
                                {t("checkout.popular")}
                              </span>
                            ) : null}
                          </span>
                          <span className="block text-xs text-zinc-400">{t(`pricing.plan.${p.id}.tagline`)}</span>
                        </span>
                      </span>
                      <span className="text-right text-sm font-semibold tabular-nums">
                        {formatPrice(shown)}
                        <span className="block text-xs font-normal text-zinc-500">
                          {interval === "monthly" ? t("checkout.per_month") : t("checkout.per_year")}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className={`${styles.toggle} mt-4`} role="radiogroup" aria-label={t("pricing.billing_period")}>
                <span className={`${styles.toggleThumb} ${interval === "yearly" ? styles.toggleThumbYearly : ""}`} aria-hidden />
                {(["monthly", "yearly"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={interval === value}
                    onClick={() => setBillingInterval(value)}
                    className={`relative z-10 min-h-11 rounded-full py-2 text-sm font-semibold transition-colors ${
                      interval === value ? "text-white" : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {t(value === "monthly" ? "pricing.monthly" : "pricing.yearly")}
                    {value === "yearly" ? (
                      <span className={`ml-1.5 rounded-full bg-[#7ee9b8] px-2 py-0.5 text-xs font-bold text-[#05230f]`}>
                        {t("pricing.yearly_save", { percent: YEARLY_DISCOUNT_PERCENT })}
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>

              <div className="mt-6 rounded-2xl border border-white/8 bg-white/[0.025] p-4">
                <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
                  <div>
                    <p className="text-xs text-zinc-400">{t(`pricing.plan.${planId}.name`)} · {t(interval === "monthly" ? "pricing.monthly" : "pricing.yearly")}</p>
                    <p key={`${planId}-${interval}`} className={`${styles.price} mt-1 whitespace-nowrap text-4xl font-bold tabular-nums`}>
                      {formatPrice(amount)}
                      <span className="ml-1 text-base font-medium text-zinc-400">
                        {interval === "monthly" ? t("checkout.per_month") : t("checkout.per_year")}
                      </span>
                    </p>
                  </div>
                  {interval === "yearly" ? (
                    <span className="pb-1 text-sm font-semibold text-emerald-300">
                      {t("checkout.you_save").replace("{amount}", formatPrice(saving))}
                    </span>
                  ) : null}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-zinc-500">{t("checkout.tax_note")}</p>

                <ul className="mt-4 grid gap-2 border-t border-white/8 pt-4">
                  {[`pricing.usage.${planId}`, ...plan.perks.map((_, i) => `pricing.plan.${planId}.perk.${i}`)].map((perkKey, i) => (
                    <li
                      key={`${planId}-${i}`}
                      className={`${styles.perk} flex items-center gap-2.5 text-sm text-zinc-200`}
                      style={{ animationDelay: `${i * 55}ms` }}
                    >
                      <span className={styles.perkIcon} aria-hidden>
                        <Check className="h-3 w-3" strokeWidth={3} />
                      </span>
                      {t(perkKey)}
                    </li>
                  ))}
                </ul>
              </div>

              {showDiscount ? (
                <input
                  value={discountCode}
                  onChange={(e) => setDiscountCode(e.target.value.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64))}
                  placeholder={t("checkout.discount_label")}
                  aria-label={t("checkout.discount_label")}
                  className="mt-4 w-full rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-purple-400/60 focus:outline-none"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setShowDiscount(true)}
                  className="mt-1 min-h-11 text-xs font-medium text-purple-300 underline-offset-4 hover:underline"
                >
                  {t("checkout.discount_toggle")}
                </button>
              )}

              {auth !== "subscribed" ? (
                <label
                  className={`${styles.consent} ${nudge ? styles.consentNudge : ""} mt-4 flex cursor-pointer gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 text-xs leading-relaxed text-zinc-300`}
                >
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => {
                      setConsent(e.target.checked);
                      if (e.target.checked) setError(null);
                    }}
                    className="mt-0.5 h-4 w-4 flex-none accent-purple-500"
                  />
                  <span>
                    {t("checkout.terms_consent")}{" "}
                    <Link href={TERMS_PATH} className="text-purple-300 underline-offset-2 hover:underline" target="_blank">
                      {t("legal.terms")}
                    </Link>
                    <br />
                    {t("pricing.withdrawal_consent")}{" "}
                    <Link href={REFUND_PATH} className="text-purple-300 underline-offset-2 hover:underline" target="_blank">
                      {t("legal.refund")}
                    </Link>
                  </span>
                </label>
              ) : null}
              <p className="mt-2 px-1 text-xs text-zinc-400">
                <LegalNoticeLinks newTab className="underline underline-offset-2 hover:text-zinc-200" />
              </p>

              <button
                type="button"
                onClick={() => void handleSubmit()}
                disabled={submitting || auth === "loading"}
                className={`${styles.cta} mt-5 flex w-full items-center justify-center gap-2 px-5 py-4 text-base font-bold text-white`}
              >
                {submitting ? <span className={styles.spinner} aria-hidden /> : <Lock className="h-4 w-4" />}
                {ctaLabel}
                {!submitting ? <ArrowRight className={`${styles.ctaArrow} h-4 w-4 rtl:rotate-180`} /> : null}
              </button>

              {error ? (
                <p role="alert" className="mt-3 text-center text-xs font-medium text-amber-300">
                  {error}
                </p>
              ) : null}

              <p className={styles.trust}>
                <span>{t("checkout.trust.secure")}</span>
                <span>{t("checkout.trust.instant")}</span>
                <span>{t("checkout.trust.cancel")}</span>
              </p>

              <p className="mt-5 text-center text-xs leading-relaxed text-zinc-500">
                {t("checkout.mor_note")}
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
