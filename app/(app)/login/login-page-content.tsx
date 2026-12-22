"use client";

import Link from "next/link";
import { useEffect, useMemo } from "react";
import { KaiEmailLogin } from "@/components/auth/KaiEmailLogin";
import { KaiStage, type KaiStageLabels } from "@/components/kai-stage/KaiStage";
import type { KaiLines } from "@/components/kai-stage/kai-engine";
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

  const lines = useMemo<KaiLines>(
    () => ({
      hello: t("login.kai.hello"),
      typeEmail: t("login.kai.type_email"),
      emailOk: t("login.kai.email_ok"),
      checking: t("login.kai.checking"),
      codeSent: t("login.kai.code_sent"),
      notLooking: t("login.kai.not_looking"),
      wrong: t("login.kai.wrong"),
      success: t("login.kai.success"),
      noAccount: t("login.kai.no_account_say"),
      expired: t("login.kai.expired_say"),
      signup: t("login.kai.signup_say"),
      wake: t("login.kai.wake"),
      poke: [t("login.kai.poke1"), t("login.kai.poke2")],
    }),
    [t],
  );

  const labels = useMemo<KaiStageLabels>(
    () => ({
      // Kai's heartbeat; "Pulse" alone read as the visitor's own.
      pulse: "KAI",
      coaches: t("login.kai.hud_coaches"),
      online: t("login.kai.hud_online"),
      tagline: t("login.kai.intro_tagline"),
      tap: t("login.kai.intro_tap"),
      skip: t("login.kai.intro_skip"),
    }),
    [t],
  );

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
