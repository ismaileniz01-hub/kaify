"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Lock } from "lucide-react";
import { useLang } from "@/lib/lang-context";
import { ApiClientError } from "@/lib/api/client";
import { fetchWebCheckoutProfile } from "@/lib/billing/web-checkout-profile";
import { PRIVACY_PATH, REFUND_PATH, TERMS_PATH } from "@/lib/legal/constants";
import { TRIAL_DAYS, TRIAL_PRICE_USD } from "@/lib/billing/trial";

const PATH = "/checkout/trial";

/**
 * The paid 3-day trial ($1.99 by card, lower limits, never renews). Same
 * clickwrap as the plan checkout (Terms + Privacy and the withdrawal notice),
 * then Creem's hosted checkout for the single order.
 */
export function TrialCheckout() {
  const { t, lang } = useLang();
  const router = useRouter();
  const [auth, setAuth] = useState<"loading" | "guest" | "ready">("loading");
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const price = new Intl.NumberFormat(lang, { style: "currency", currency: "USD" }).format(TRIAL_PRICE_USD);

  useEffect(() => {
    let cancelled = false;
    void fetchWebCheckoutProfile().then((profile) => {
      if (!cancelled) setAuth(profile ? "ready" : "guest");
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const submit = useCallback(async () => {
    setError(null);
    if (auth === "guest") {
      router.push(`/signup?next=${encodeURIComponent(PATH)}`);
      return;
    }
    if (!consent) {
      setError(t("checkout.consent_needed"));
      return;
    }
    setSubmitting(true);
    try {
      const { startCreemTrialCheckout } = await import("@/lib/billing/creem-checkout-client");
      await startCreemTrialCheckout();
    } catch (err) {
      setSubmitting(false);
      if (err instanceof ApiClientError && err.code === "UNAUTHORIZED") setAuth("guest");
      else if (err instanceof ApiClientError && err.code === "CONFLICT") setError(t("checkout.trial.used"));
      else setError(t("checkout.error"));
    }
  }, [auth, consent, router, t]);

  return (
    <div className="min-h-dvh bg-[#07050d] px-5 py-10 text-white">
      <main className="mx-auto max-w-md">
        <Link href="/pricing" className="inline-flex items-center gap-1.5 text-sm text-zinc-400 hover:text-white">
          <ArrowLeft className="h-4 w-4" />
          {t("checkout.back")}
        </Link>
        <section className="mt-6 rounded-3xl border border-white/10 bg-white/[0.04] p-6">
          <h1 className="text-lg font-bold">{t("checkout.trial.title", { days: TRIAL_DAYS })}</h1>
          <p className="mt-3 text-4xl font-extrabold tabular-nums">{price}</p>
          <p className="mt-2 text-sm text-zinc-400">{t("checkout.trial.note", { days: TRIAL_DAYS })}</p>

          {auth !== "guest" ? (
            <label className="mt-5 flex cursor-pointer gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 text-xs leading-relaxed text-zinc-300">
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
                {" · "}
                <Link href={PRIVACY_PATH} className="text-purple-300 underline-offset-2 hover:underline" target="_blank">
                  {t("legal.privacy")}
                </Link>
                <br />
                {t("pricing.withdrawal_consent")}{" "}
                <Link href={REFUND_PATH} className="text-purple-300 underline-offset-2 hover:underline" target="_blank">
                  {t("legal.refund")}
                </Link>
              </span>
            </label>
          ) : null}

          <button
            type="button"
            onClick={() => void submit()}
            disabled={submitting || auth === "loading"}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-purple-600 px-5 py-3.5 text-base font-bold text-white transition hover:bg-purple-500 disabled:opacity-60"
          >
            <Lock className="h-4 w-4" />
            {auth === "guest" ? t("checkout.signin_cta") : t("checkout.trial.cta")}
          </button>

          {error ? (
            <p role="alert" className="mt-3 text-center text-xs font-medium text-amber-300">
              {error}
            </p>
          ) : null}

          <p className="mt-5 text-center text-[11px] leading-relaxed text-zinc-500">{t("checkout.mor_note")}</p>
        </section>
      </main>
    </div>
  );
}
