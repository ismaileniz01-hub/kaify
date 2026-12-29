"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { useLang } from "@/lib/lang-context";
import { useNativeApp } from "@/lib/native/platform";
import {
  OPEN_COOKIE_PREFERENCES_EVENT,
  hasAnalyticsConsent,
  hasCookieConsentChoice,
  hasGlobalPrivacyControl,
  writeCookieConsent,
} from "@/lib/legal/cookie-consent";
import { COOKIES_PATH } from "@/lib/legal/constants";
import { MOTION_EXIT_MS, usePresence } from "@/lib/motion/use-presence";

const LEGAL_ONLY_PREFIXES = [
  "/privacy",
  "/terms",
  "/terms&conditions",
  "/cookies",
  "/kvkk",
  "/disclaimer",
  "/delete-account",
  "/admin",
];

/**
 * Site-wide cookie banner (accept / reject non-essential cookies).
 * Portaled to document.body so landing layout cannot hide it.
 *
 * K-081: "Manage preferences" opens real controls here (it used to link to the
 * policy page), the panel can be reopened from the footer, the cookie page and
 * Settings to change or withdraw a choice, and Global Privacy Control keeps
 * optional cookies off.
 */
export function CookieConsentBanner() {
  const { t } = useLang();
  const pathname = usePathname();
  const isNativeApp = useNativeApp();
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  const [mode, setMode] = useState<"banner" | "prefs">("banner");
  const [analytics, setAnalytics] = useState(false);
  const [gpc, setGpc] = useState(false);
  const presence = usePresence(visible);
  const attributeTimerRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    setMounted(true);
  }, []);

  useEffect(
    () => () => {
      if (attributeTimerRef.current !== null) {
        window.clearTimeout(attributeTimerRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    if (isNativeApp !== false) {
      setVisible(false);
      document.documentElement.removeAttribute("data-cookie-banner");
      return;
    }
    if (LEGAL_ONLY_PREFIXES.some((p) => pathname.startsWith(p))) {
      setVisible(false);
      document.documentElement.removeAttribute("data-cookie-banner");
      return;
    }
    const show = !hasCookieConsentChoice();
    setVisible(show);
    if (show) {
      document.documentElement.setAttribute("data-cookie-banner", "open");
    } else {
      document.documentElement.removeAttribute("data-cookie-banner");
    }
  }, [pathname, isNativeApp]);

  useEffect(() => {
    if (isNativeApp !== false) return;
    const open = () => {
      setGpc(hasGlobalPrivacyControl());
      setAnalytics(hasAnalyticsConsent());
      setMode("prefs");
      setVisible(true);
      document.documentElement.setAttribute("data-cookie-banner", "open");
    };
    window.addEventListener(OPEN_COOKIE_PREFERENCES_EVENT, open);
    return () => window.removeEventListener(OPEN_COOKIE_PREFERENCES_EVENT, open);
  }, [isNativeApp]);

  const openPrefs = () => {
    setGpc(hasGlobalPrivacyControl());
    setAnalytics(hasAnalyticsConsent());
    setMode("prefs");
  };

  const choose = (choice: "accepted" | "rejected") => {
    writeCookieConsent(choice);
    setVisible(false);
    if (attributeTimerRef.current !== null) {
      window.clearTimeout(attributeTimerRef.current);
    }
    attributeTimerRef.current = window.setTimeout(() => {
      document.documentElement.removeAttribute("data-cookie-banner");
      attributeTimerRef.current = null;
    }, MOTION_EXIT_MS);
  };

  if (!mounted || !presence.mounted || isNativeApp !== false) return null;

  const prefs = mode === "prefs";

  return createPortal(
    <div
      role="dialog"
      aria-labelledby="cookie-banner-title"
      aria-live="polite"
      data-state={presence.state}
      className="motion-sheet ck"
    >
      <div className="ck__text">
        <p id="cookie-banner-title" className="ck__title">
          {prefs ? t("cookies.prefs.title") : t("cookies.banner.title")}
        </p>
        {prefs ? (
          <div className="ck__rows" data-testid="cookie-preferences">
            <label>
              <input type="checkbox" checked disabled />
              <span>
                <b>{t("cookies.prefs.essential")}:</b> {t("cookies.prefs.essential_desc")}
              </span>
            </label>
            <label>
              <input
                type="checkbox"
                checked={analytics && !gpc}
                disabled={gpc}
                onChange={(e) => setAnalytics(e.target.checked)}
              />
              <span>
                <b>{t("cookies.prefs.analytics")}:</b> {t("cookies.prefs.analytics_desc")}
              </span>
            </label>
            {gpc ? <p>{t("cookies.prefs.gpc")}</p> : null}
          </div>
        ) : (
          <p>
            <b>{t("cookies.prefs.essential")}:</b> {t("cookies.prefs.essential_desc")}{" "}
            <b>{t("cookies.prefs.analytics")}:</b> {t("cookies.prefs.analytics_desc")}
          </p>
        )}
        <div className="ck__links">
          {prefs ? null : (
            <button type="button" onClick={openPrefs}>
              {t("cookies.banner.manage")}
            </button>
          )}
          <Link href={COOKIES_PATH}>{t("legal.cookie_policy")}</Link>
        </div>
      </div>
      {/* Saying no is as easy to see and to press as saying yes. */}
      <div className="ck__go">
        {prefs ? (
          <button type="button" onClick={() => choose(analytics && !gpc ? "accepted" : "rejected")}>
            {t("cookies.prefs.save")}
          </button>
        ) : (
          <>
            <button type="button" onClick={() => choose("rejected")}>
              {t("cookies.banner.reject")}
            </button>
            <button type="button" onClick={() => choose("accepted")}>
              {t("cookies.banner.accept")}
            </button>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
