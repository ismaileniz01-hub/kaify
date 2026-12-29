"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLang } from "@/components/site/texts";
import { ApiClientError } from "@/lib/api/client";
import { fetchWebCheckoutProfile } from "@/lib/billing/web-checkout-profile";
import { CheckoutShell, Consent, PayButton } from "./parts";

type Props = {
  /** This page, for the way back after signing up. */
  path: string;
  title: string;
  price: string;
  note: string;
  payLabel: string;
  /** Opens Creem's hosted page for the order. */
  start: () => Promise<void>;
  /** Shown when the server says this member cannot place the order. */
  refused?: string;
};

/** One order, one price: the trial and the lifetime plan. */
export function SingleOrder({ path, title, price, note, payLabel, start, refused }: Props) {
  const { t } = useLang();
  const router = useRouter();
  const [auth, setAuth] = useState<"loading" | "guest" | "ready">("loading");
  const [consent, setConsent] = useState(false);
  const [missing, setMissing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      router.push(`/signup?next=${encodeURIComponent(path)}`);
      return;
    }
    if (!consent) {
      setMissing(true);
      setError(t("checkout.consent_needed"));
      return;
    }
    setSubmitting(true);
    try {
      await start();
    } catch (err) {
      setSubmitting(false);
      if (err instanceof ApiClientError && err.code === "UNAUTHORIZED") setAuth("guest");
      else if (refused && err instanceof ApiClientError && err.code === "CONFLICT") setError(refused);
      else setError(t("checkout.error"));
    }
  }, [auth, consent, path, refused, router, start, t]);

  return (
    <CheckoutShell>
      <section className="s-order s-order--single">
        <h1 className="s-h2">{title}</h1>
        <p className="s-order__amount">{price}</p>
        <p>{note}</p>
        {auth === "guest" ? null : (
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
          label={auth === "guest" ? t("checkout.signin_cta") : submitting ? t("checkout.cta_loading") : payLabel}
          busy={submitting}
          disabled={submitting || auth === "loading"}
          error={error}
          onPay={() => void submit()}
        />
      </section>
    </CheckoutShell>
  );
}
