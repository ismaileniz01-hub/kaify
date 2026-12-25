"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { useEscapeClose } from "@/hooks/useEscapeClose";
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
  const panelRef = useRef<HTMLDivElement>(null);
  /** Opened from the footer or Settings after a choice was already made. */
  const [reopened, setReopened] = useState(false);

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
      setReopened(hasCookieConsentChoice());
      setVisible(true);
      document.documentElement.setAttribute("data-cookie-banner", "open");
    };
    window.addEventListener(OPEN_COOKIE_PREFERENCES_EVENT, open);
    return () => window.removeEventListener(OPEN_COOKIE_PREFERENCES_EVENT, open);
  }, [isNativeApp]);

  // The page keeps exactly this much room free, so the banner never sits on
  // top of the chat field, the tab bar or a button.
  const shown = mounted && presence.mounted && isNativeApp === false;
  useEffect(() => {
    const panel = panelRef.current;
    if (!shown || !panel) return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => {
      root.style.setProperty("--cookie-banner-h", `${panel.offsetHeight}px`);
    });
    observer.observe(panel);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--cookie-banner-h");
    };
  }, [shown]);

  // Escape leaves the preferences without changing anything. The first
  // question itself stays until it is answered.
  useEscapeClose(shown && visible && mode === "prefs", () => {
    if (!reopened) {
      setMode("banner");
      return;
    }
    setVisible(false);
    document.documentElement.removeAttribute("data-cookie-banner");
  });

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

  if (!shown) return null;

  const prefs = mode === "prefs";
  return createPortal(
    <div
      ref={panelRef}
      role="dialog"
      aria-labelledby="cookie-banner-title"
      aria-live="polite"
      data-state={presence.state}
      className="motion-sheet cookie-banner"
    >
      <div className="cookie-banner__inner">
        <div className="min-w-0 flex-1">
          <p id="cookie-banner-title" className="cookie-banner__title">
            {prefs ? t("cookies.prefs.title") : t("cookies.banner.title")}
          </p>
          {prefs ? (
            <div className="mt-3 flex flex-col gap-2" data-testid="cookie-preferences">
              <label className="cookie-banner__option">
                <input type="checkbox" checked disabled className="mt-1" />
                <span>
                  <strong>{t("cookies.prefs.essential")}</strong>
                  {" — "}
                  {t("cookies.prefs.essential_desc")}
                </span>
              </label>
              <label className="cookie-banner__option cursor-pointer">
                <input
                  type="checkbox"
                  checked={analytics && !gpc}
                  disabled={gpc}
                  onChange={(e) => setAnalytics(e.target.checked)}
                  className="mt-1"
                />
                <span>
                  <strong>{t("cookies.prefs.analytics")}</strong>
                  {" — "}
                  {t("cookies.prefs.analytics_desc")}
                </span>
              </label>
              {gpc ? <p className="text-xs text-emerald-300">{t("cookies.prefs.gpc")}</p> : null}
            </div>
          ) : null}
          <p className="cookie-banner__text">
            {t("cookies.banner.short")}{" "}
            <Link href={COOKIES_PATH}>{t("cookies.banner.cookies_link")}</Link>
          </p>
        </div>
        {prefs ? (
          <div className="cookie-banner__actions">
            <button
              type="button"
              onClick={() => choose(analytics && !gpc ? "accepted" : "rejected")}
              className="cookie-banner__choice"
            >
              {t("cookies.prefs.save")}
            </button>
          </div>
        ) : (
          <div className="cookie-banner__actions">
            {/* Same size, same colour: refusing is as easy as accepting. */}
            <button type="button" onClick={() => choose("rejected")} className="cookie-banner__choice">
              {t("cookies.banner.reject")}
            </button>
            <button type="button" onClick={() => choose("accepted")} className="cookie-banner__choice">
              {t("cookies.banner.accept")}
            </button>
            <button type="button" onClick={openPrefs} className="cookie-banner__manage">
              {t("cookies.banner.manage")}
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
