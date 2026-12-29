"use client";

import { useEffect, useState } from "react";
import { SignupWizard } from "@/components/auth/SignupWizard";
import { CurrentLanguage } from "@/components/i18n/CurrentLanguage";
import { KaiStage } from "@/components/kai-stage/KaiStage";
import { useKaiTexts } from "@/components/kai-stage/use-kai-texts";
import { LANG_OPTIONS, useLang, type LangCode } from "@/lib/lang-context";
import { captureReferralFromUrl } from "@/lib/referral";

/** Sign-up on the same Kai stage as sign-in, without the first-launch intro. */
export function SignupPageContent({ redirectTo }: { redirectTo: string }) {
  const { lang, setLang, t } = useLang();
  const { lines, labels } = useKaiTexts("signup");
  const [profileSteps, setProfileSteps] = useState(false);

  useEffect(() => {
    captureReferralFromUrl(window.location.search);
  }, []);

  return (
    <main className="login-page">
      <h1 className="sr-only">{t("signup.page.title")}</h1>
      <KaiStage
        lines={lines}
        labels={labels}
        assetBase="/kai"
        intro={false}
        greeting="signup"
        small={profileSteps}
        homeLink
        headerRight={
          <label className="lang">
            <span className="sr">{t("settings.lang")}</span>
            <CurrentLanguage lang={lang} className="now" />
            <select value={lang} onChange={(event) => setLang(event.target.value as LangCode)}>
              {LANG_OPTIONS.map((option) => (
                <option key={option.code} value={option.code}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        }
      >
        <SignupWizard redirectTo={redirectTo} onProfileSteps={setProfileSteps} />
      </KaiStage>
    </main>
  );
}
