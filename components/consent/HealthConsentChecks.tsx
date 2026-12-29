"use client";

import { LegalNoticeLinks } from "@/components/consent/LegalNoticeLinks";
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
    <fieldset className="flex flex-col gap-2" data-testid="health-consent">
      <legend className="signup-field-label">{t("consent.ai.title")}</legend>
      <p className="text-xs leading-relaxed text-zinc-400">{t("consent.ai.desc")}</p>
      <label className="flex cursor-pointer gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
        <input
          type="checkbox"
          checked={health}
          onChange={(e) => onHealthChange(e.target.checked)}
          className="mt-1"
        />
        <span className="text-sm text-zinc-300">{t("consent.ai.health")}</span>
      </label>
      <label className="flex cursor-pointer gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
        <input
          type="checkbox"
          checked={ai}
          onChange={(e) => onAiChange(e.target.checked)}
          className="mt-1"
        />
        <span className="text-sm text-zinc-300">{t("consent.ai.processing")}</span>
      </label>
      <p className="text-xs text-zinc-500">
        {t("consent.ai.footer")} <LegalNoticeLinks className="text-violet-300 underline" />
      </p>
    </fieldset>
  );
}
