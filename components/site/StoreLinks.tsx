import { APP_STORE_URL, PLAY_STORE_URL } from "@/lib/marketing/store-links";

/**
 * K-085: only the stores whose listing URL is configured
 * (NEXT_PUBLIC_APP_STORE_URL / NEXT_PUBLIC_PLAY_STORE_URL). With neither set
 * nothing shows, instead of two links that 404.
 */
export function StoreLinks() {
  if (!APP_STORE_URL && !PLAY_STORE_URL) return null;
  return (
    <>
      {APP_STORE_URL ? (
        <li>
          <a href={APP_STORE_URL} target="_blank" rel="noopener noreferrer">
            App Store
          </a>
        </li>
      ) : null}
      {PLAY_STORE_URL ? (
        <li>
          <a href={PLAY_STORE_URL} target="_blank" rel="noopener noreferrer">
            Google Play
          </a>
        </li>
      ) : null}
    </>
  );
}
