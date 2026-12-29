"use client";

import Link from "next/link";
import { useLang } from "@/lib/lang-context";

type Props = {
  checked: boolean;
  onChange: (checked: boolean) => void;
};

/** Terms, privacy, the health disclaimer and the minimum age, in one box. */
export function LegalConsentCheckbox({ checked, onChange }: Props) {
  const { t } = useLang();
  return (
    <label className="consent-check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        {t("login.legal_prefix")} <Link href="/terms">{t("login.terms_link")}</Link>
        {", "}
        <Link href="/privacy">{t("login.privacy_link")}</Link>
        {", "}
        <Link href="/disclaimer">{t("login.disclaimer_link")}</Link>
        {". "}
        {t("login.legal_age_guardian")}
      </span>
    </label>
  );
}
