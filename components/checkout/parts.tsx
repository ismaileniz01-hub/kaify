"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, Lock } from "lucide-react";
import { KaifyMark } from "@/components/brand/KaifyMark";
import { useLang } from "@/components/site/texts";
import { PRIVACY_PATH, REFUND_PATH, TERMS_PATH } from "@/lib/legal/constants";

/** The payment pages keep one way out, back to the prices, and nothing else. After paying there is none. */
export function CheckoutShell({ back = true, children }: { back?: boolean; children: ReactNode }) {
  const { t } = useLang();
  return (
    <div className="site s-checkout">
      <header className="s-wrap s-checkout__bar">
        <Link href="/" className="s-nav__brand" aria-label="Kaify AI">
          <KaifyMark size={16} />
        </Link>
        {back ? (
          <Link href="/pricing" className="s-link">
            <ArrowLeft size={18} aria-hidden className="rtl:-scale-x-100" />
            {t("checkout.back")}
          </Link>
        ) : null}
      </header>
      <main id="main-content" tabIndex={-1} className="s-wrap">
        {children}
      </main>
    </div>
  );
}

/** Terms, privacy and the withdrawal notice: one box, ticked before paying. */
export function Consent({
  checked,
  missing,
  onChange,
}: {
  checked: boolean;
  /** The buyer pressed the button without the tick. */
  missing: boolean;
  onChange: (checked: boolean) => void;
}) {
  const { t } = useLang();
  return (
    <label className="s-consent" data-missing={missing || undefined}>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>
        {t("checkout.terms_consent")}{" "}
        <Link href={TERMS_PATH} target="_blank">
          {t("legal.terms")}
        </Link>
        {", "}
        <Link href={PRIVACY_PATH} target="_blank">
          {t("legal.privacy")}
        </Link>
        <br />
        {t("pricing.withdrawal_consent")}{" "}
        <Link href={REFUND_PATH} target="_blank">
          {t("legal.refund")}
        </Link>
      </span>
    </label>
  );
}

export function PayButton({
  label,
  busy,
  disabled,
  error,
  onPay,
}: {
  label: string;
  busy: boolean;
  disabled: boolean;
  error: string | null;
  onPay: () => void;
}) {
  const { t } = useLang();
  return (
    <>
      <button type="button" className="s-btn" onClick={onPay} disabled={disabled} aria-busy={busy}>
        <Lock size={18} aria-hidden />
        {label}
      </button>
      {error ? (
        <p role="alert" className="s-checkout__error">
          {error}
        </p>
      ) : null}
      <p className="s-small">{t("checkout.mor_note")}</p>
    </>
  );
}
