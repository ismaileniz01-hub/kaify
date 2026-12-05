"use client";

import { openCookiePreferences } from "@/lib/legal/cookie-consent";
import { useLang } from "@/lib/lang-context";

/** K-081: opens the cookie preferences panel (change or withdraw consent). */
export function CookiePreferencesButton({ className }: { className?: string }) {
  const { t } = useLang();
  return (
    <button type="button" onClick={openCookiePreferences} className={className}>
      {t("cookies.prefs.open")}
    </button>
  );
}
