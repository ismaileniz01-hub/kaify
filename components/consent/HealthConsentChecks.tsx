"use client";

import Link from "next/link";
import { PRIVACY_PATH } from "@/lib/legal/constants";
import { useLang } from "@/lib/lang-context";

type Props = {
  health: boolean;
  ai: boolean;
  onHealthChange: (checked: boolean) => void;
  onAiChange: (checked: boolean) => void;
};

/**
 * K-065: the two explicit consents (health data, AI processing) shown before a
 * form stores health data. Same wording as the in-app consent gate.
 */
export function HealthConsentChecks({ health, ai, onHealthChange, onAiChange }: Props) {
  const { t } = useLang();
  return (
    <fieldset className="consent-checks" data-testid="health-consent">
      <legend className="form-label">{t("consent.ai.title")}</legend>
      <label className="consent-check">
        <input type="checkbox" checked={health} onChange={(e) => onHealthChange(e.target.checked)} />
        <span>{t("consent.ai.health")}</span>
      </label>
      <label className="consent-check">
        <input type="checkbox" checked={ai} onChange={(e) => onAiChange(e.target.checked)} />
        <span>{t("consent.ai.processing")}</span>
      </label>
      <p className="form-note">
        {t("consent.ai.footer")} <Link href={PRIVACY_PATH}>{t("login.privacy_link")}</Link>
      </p>
    </fieldset>
  );
}
