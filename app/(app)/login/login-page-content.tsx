"use client";

import Link from "next/link";
import { useEffect } from "react";
import { KaiEmailLogin } from "@/components/auth/KaiEmailLogin";
import { KaiStage } from "@/components/kai-stage/KaiStage";
import { useKaiTexts } from "@/components/kai-stage/use-kai-texts";
import { useLang } from "@/lib/lang-context";
import type { AuthMode } from "@/lib/auth/safe-redirect";
import { captureReferralFromUrl } from "@/lib/referral";
import { useNativeApp } from "@/lib/native/platform";
import { useKeyboardOffset } from "@/hooks/useKeyboardOffset";

type LoginPageContentProps = {
  mode: AuthMode;
  redirectTo: string;
  /** Signed out because the plan ran out: open on the expiry notice. */
  expired?: boolean;
};

export function LoginPageContent({ mode, redirectTo, expired = false }: LoginPageContentProps) {
  const { t } = useLang();
  const native = useNativeApp();
  useKeyboardOffset();

  useEffect(() => {
    captureReferralFromUrl(window.location.search);
  }, []);

  useEffect(() => {
    if (mode !== "signup" || native === true || native === null) return;
    const params = new URLSearchParams();
    if (redirectTo !== "/welcome") params.set("next", redirectTo);
    const q = params.toString();
    window.location.replace(q ? `/signup?${q}` : "/signup");
  }, [mode, native, redirectTo]);

  const { lines, labels } = useKaiTexts("login");

  return (
    <main className="login-page">
      <h1 className="sr-only">{t("login.kai.title")}</h1>
      <KaiStage
        lines={lines}
        labels={labels}
        assetBase="/kai"
        greeting={expired ? "expired" : "hello"}
        footer={
          <>
            {t("login.terms")} <Link href="/terms">{t("login.terms_link")}</Link> {t("login.legal_and")}{" "}
            <Link href="/privacy">{t("login.privacy_link")}</Link>
          </>
        }
      >
        <KaiEmailLogin redirectTo={redirectTo} initialStep={expired ? "expired" : "email"} />
      </KaiStage>
    </main>
  );
}
