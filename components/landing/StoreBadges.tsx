"use client";

import { APP_STORE_URL, PLAY_STORE_URL } from "@/lib/marketing/store-links";
import { useLang } from "@/lib/lang-context";

/**
 * App Store / Google Play badges under the homepage hero. Like
 * StoreDownloadButtons (K-085), each badge renders only once its listing URL
 * is configured (NEXT_PUBLIC_APP_STORE_URL / NEXT_PUBLIC_PLAY_STORE_URL), so
 * nothing shows before the apps are listed. Text-only badges in the stores'
 * shape; the official badge artwork can replace them later.
 */
export function StoreBadges({ className = "" }: { className?: string }) {
  const { t } = useLang();
  if (!APP_STORE_URL && !PLAY_STORE_URL) return null;
  return (
    <div className={`store-badges ${className}`}>
      {APP_STORE_URL ? (
        <a href={APP_STORE_URL} target="_blank" rel="noopener noreferrer" className="store-badge">
          <span className="store-badge__top">{t("landing.store.badge_apple_top")}</span>
          <span className="store-badge__name">App Store</span>
        </a>
      ) : null}
      {PLAY_STORE_URL ? (
        <a href={PLAY_STORE_URL} target="_blank" rel="noopener noreferrer" className="store-badge">
          <span className="store-badge__top">{t("landing.store.badge_google_top")}</span>
          <span className="store-badge__name">Google Play</span>
        </a>
      ) : null}
    </div>
  );
}
