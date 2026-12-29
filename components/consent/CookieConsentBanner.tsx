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
import { COOKIES_PATH, TERMS_PATH } from "@/lib/legal/constants";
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
  const { t, textsReady } = useLang();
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

  if (!mounted || !textsReady || !presence.mounted || isNativeApp !== false) return null;

  return createPortal(
    <div
      role="dialog"
      aria-labelledby="cookie-banner-title"
      aria-live="polite"
      data-state={presence.state}
      className="motion-sheet fixed inset-x-0 bottom-0 z-[9999] border-t border-white/10 bg-zinc-950/98 p-4 pb-[calc(var(--safe-bottom)+1rem)] shadow-[0_-8px_40px_rgba(0,0,0,0.45)] backdrop-blur-md sm:p-5 sm:pb-[calc(var(--safe-bottom)+1.25rem)]"
    >
      <div className="mx-auto flex max-w-4xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          <p id="cookie-banner-title" className="text-sm font-semibold text-white">
            {mode === "prefs" ? t("cookies.prefs.title") : t("cookies.banner.title")}
          </p>
          {mode === "prefs" ? (
            <div className="mt-3 flex flex-col gap-2" data-testid="cookie-preferences">
              <label className="flex gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
                <input type="checkbox" checked disabled className="mt-1" />
                <span className="text-xs text-zinc-300">
                  <span className="font-semibold text-white">{t("cookies.prefs.essential")}</span>
                  {" — "}
                  {t("cookies.prefs.essential_desc")}
                </span>
              </label>
              <label className="flex cursor-pointer gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
                <input
                  type="checkbox"
                  checked={analytics && !gpc}
                  disabled={gpc}
                  onChange={(e) => setAnalytics(e.target.checked)}
                  className="mt-1"
                />
                <span className="text-xs text-zinc-300">
                  <span className="font-semibold text-white">{t("cookies.prefs.analytics")}</span>
                  {" — "}
                  {t("cookies.prefs.analytics_desc")}
                </span>
              </label>
              {gpc ? <p className="text-xs text-violet-200">{t("cookies.prefs.gpc")}</p> : null}
            </div>
          ) : null}
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
            {t("cookies.banner.short")}{" "}
            {t("cookies.banner.legal_prefix")}{" "}
            <Link
              href={TERMS_PATH}
              className="text-violet-300 underline underline-offset-2 hover:text-violet-200"
            >
              {t("cookies.banner.terms_link")}
            </Link>{" "}
            {t("cookies.banner.legal_and")}{" "}
            <Link
              href={COOKIES_PATH}
              className="text-violet-300 underline underline-offset-2 hover:text-violet-200"
            >
              {t("cookies.banner.cookies_link")}
            </Link>
            .
          </p>
        </div>
        {mode === "prefs" ? (
          <div className="flex shrink-0 flex-wrap gap-2">
            <button
              type="button"
              onClick={() => choose(analytics && !gpc ? "accepted" : "rejected")}
              className="min-h-11 flex-1 rounded-full bg-violet-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-violet-500 sm:flex-none"
            >
              {t("cookies.prefs.save")}
            </button>
          </div>
        ) : (
        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={() => choose("rejected")}
            className="min-h-11 flex-1 rounded-full border border-white/15 px-4 py-2.5 text-xs font-medium text-zinc-300 hover:bg-white/5 sm:flex-none"
          >
            {t("cookies.banner.reject")}
          </button>
          <button
            type="button"
            onClick={openPrefs}
            className="min-h-11 flex flex-1 items-center justify-center rounded-full border border-white/15 px-4 py-2.5 text-xs font-medium text-zinc-300 hover:bg-white/5 sm:flex-none"
          >
            {t("cookies.banner.manage")}
          </button>
          <button
            type="button"
            onClick={() => choose("accepted")}
            className="min-h-11 flex-1 rounded-full bg-violet-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-violet-500 sm:flex-none"
          >
            {t("cookies.banner.accept")}
          </button>
        </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
