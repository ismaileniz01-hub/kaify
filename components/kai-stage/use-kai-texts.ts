"use client";

import { useMemo } from "react";
import { useLang } from "@/lib/lang-context";
import type { KaiLines } from "./kai-engine";
import type { KaiStageLabels } from "./KaiStage";

/** What Kai says and what the stage shows, for signing in or signing up. */
export function useKaiTexts(page: "login" | "signup"): { lines: KaiLines; labels: KaiStageLabels } {
  const { t } = useLang();
  return useMemo(
    () => ({
      lines: {
        hello: page === "signup" ? t("login.kai.signup_say") : t("login.kai.hello"),
        typeEmail: t("login.kai.type_email"),
        emailOk: t("login.kai.email_ok"),
        checking: t("login.kai.checking"),
        codeSent: page === "signup" ? t("signup.wizard.verify.title") : t("login.kai.code_sent"),
        notLooking: t("login.kai.not_looking"),
        wrong: t("login.kai.wrong"),
        success: t("login.kai.success"),
        noAccount: t("login.kai.no_account_say"),
        expired: t("login.kai.expired_say"),
        signup: t("login.kai.signup_say"),
        wake: t("login.kai.wake"),
        poke: [t("login.kai.poke1"), t("login.kai.poke2")],
      },
      labels: {
        pulse: t("login.kai.hud_pulse"),
        coaches: t("login.kai.hud_coaches"),
        online: t("login.kai.hud_online"),
        tagline: t("login.kai.intro_tagline"),
        tap: t("login.kai.intro_tap"),
        skip: t("login.kai.intro_skip"),
      },
    }),
    [page, t],
  );
}
