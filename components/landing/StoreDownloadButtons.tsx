"use client";

import { useEffect, useState } from "react";
import {
  APP_STORE_URL,
  PLAY_STORE_URL,
  detectMobileStore,
  type MobileStore,
} from "@/lib/marketing/store-links";
import { useLang } from "@/lib/lang-context";

type Props = {
  /** Primary CTA style; secondary buttons stay ghost. */
  size?: "md" | "lg";
  className?: string;
};

/**
 * K-085: renders only the stores whose listing URL is configured
 * (NEXT_PUBLIC_APP_STORE_URL / NEXT_PUBLIC_PLAY_STORE_URL). With neither set
 * it renders nothing instead of two buttons that 404.
 */
export function StoreDownloadButtons({ size = "lg", className = "" }: Props) {
  const [store, setStore] = useState<MobileStore>("unknown");
  const { t } = useLang();

  useEffect(() => {
    setStore(detectMobileStore());
  }, []);

  const btn = size === "lg" ? "landing-btn landing-btn--lg" : "landing-btn";
  const deviceUrl = store === "ios" ? APP_STORE_URL : store === "android" ? PLAY_STORE_URL : null;

  if (deviceUrl) {
    return (
      <div className={`flex flex-wrap items-center justify-center gap-4 ${className}`}>
        <a
          href={deviceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`${btn} landing-btn--primary`}
        >
          {t("landing.store.download_free")}
        </a>
      </div>
    );
  }

  if (!APP_STORE_URL && !PLAY_STORE_URL) return null;

  return (
    <div className={`flex flex-col items-center justify-center gap-4 sm:flex-row ${className}`}>
      {APP_STORE_URL ? (
        <a
          href={APP_STORE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={`${btn} landing-btn--primary`}
        >
          {t("landing.store.download_app_store")}
        </a>
      ) : null}
      {PLAY_STORE_URL ? (
        <a
          href={PLAY_STORE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={`${btn} ${APP_STORE_URL ? "landing-btn--ghost" : "landing-btn--primary"}`}
        >
          {t("landing.store.download_google_play")}
        </a>
      ) : null}
    </div>
  );
}
