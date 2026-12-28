/**
 * Indexability contract. Authorization is NOT this file — robots is guidance only.
 *
 * Language lives in cookie/client preference; public URLs are not locale-prefixed.
 * Hreflang strategy: single canonical public language (English copy on static HTML).
 */

export const SEO_INDEXABLE_PATHS = [
  "/",
  "/pricing",
  "/help",
  "/trust",
  "/about",
  "/privacy",
  "/terms",
  "/refund",
  "/cookies",
  "/kvkk",
  "/disclaimer",
  "/delete-account",
] as const;

export type SeoIndexablePath = (typeof SEO_INDEXABLE_PATHS)[number];

export const SEO_PUBLIC_NOINDEX_PATHS = [
  "/login",
  "/login/mfa",
  "/signup",
] as const;

/** Prefixes search engines should not crawl (not a security control). */
export const SEO_DISALLOW_PREFIXES = [
  "/api/",
  "/admin/",
  "/welcome",
  "/chat",
  "/analytics",
  "/settings",
  "/leaderboard",
  "/market",
  "/myaccount",
  "/membership",
  "/messages",
  "/streak",
  "/trophy-road",
  "/library",
  "/login",
  "/signup",
] as const;

export const PUBLIC_APP_PATHS = [
  "/login",
  "/login/mfa",
  "/signup",
  "/pricing",
] as const;

export function isSeoIndexablePath(pathname: string): boolean {
  const path = pathname.replace(/\/+$/, "") || "/";
  return (SEO_INDEXABLE_PATHS as readonly string[]).includes(path);
}

export function isPublicAuthPath(pathname: string): boolean {
  return (
    pathname === "/login" ||
    pathname.startsWith("/login/") ||
    pathname === "/signup" ||
    pathname.startsWith("/signup/") ||
    pathname === "/auth/social-complete" ||
    pathname.startsWith("/auth/social-complete/")
  );
}

export function isPublicAppPath(pathname: string): boolean {
  if (isPublicAuthPath(pathname)) return true;
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return true;
  return pathname === "/pricing";
}

export function isAssociationPath(pathname: string): boolean {
  return (
    pathname === "/.well-known/assetlinks.json" ||
    pathname === "/.well-known/apple-app-site-association"
  );
}

export function isMarketingPath(pathname: string): boolean {
  if (pathname === "/") return true;
  if (["/pricing", "/help", "/trust", "/about"].includes(pathname)) return true;
  if (
    pathname === "/sitemap.xml" ||
    pathname === "/robots.txt" ||
    pathname === "/llms.txt"
  ) {
    return true;
  }
  return (
    pathname === "/privacy" ||
    pathname.startsWith("/privacy/") ||
    pathname === "/terms" ||
    pathname.startsWith("/terms/") ||
    pathname === "/terms&conditions" ||
    pathname === "/refund" ||
    pathname === "/checkout" ||
    pathname === "/cookies" ||
    pathname.startsWith("/cookies/") ||
    pathname === "/kvkk" ||
    pathname.startsWith("/kvkk/") ||
    pathname === "/disclaimer" ||
    pathname.startsWith("/disclaimer/") ||
    pathname === "/delete-account" ||
    pathname.startsWith("/delete-account/")
  );
}

/** Authenticated product UI — middleware may redirect guests. */
/**
 * K-134: the signed-in product lives under these routes (app/(app)). Any other
 * unknown address is not "protected": it gets a real 404, not a 307 to /login.
 * Keep in step with app/(app) (tests/ui/routing-404.test.ts checks it).
 */
export const PRODUCT_PATH_PREFIXES = [
  "/analytics",
  "/chat",
  "/leaderboard",
  "/library",
  "/messages",
  "/myaccount",
  "/membership",
  "/settings",
  "/streak",
  "/trophy-road",
  "/welcome",
] as const;

export function isProtectedProductPath(pathname: string): boolean {
  if (pathname.startsWith("/api/")) return false;
  if (isAssociationPath(pathname)) return false;
  if (isMarketingPath(pathname)) return false;
  if (isPublicAppPath(pathname)) return false;
  if (pathname.startsWith("/_next/")) return false;
  if (
    pathname === "/opengraph-image" ||
    pathname.startsWith("/opengraph-image/") ||
    pathname === "/twitter-image" ||
    pathname.startsWith("/twitter-image/") ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml" ||
    pathname === "/manifest.json" ||
    pathname === "/favicon.ico"
  ) {
    return false;
  }
  // Static files from public/ (K-088): guests must get them, not a /login redirect.
  if (
    pathname === "/sw.js" ||
    pathname.startsWith("/.well-known/") ||
    pathname.startsWith("/legal/") ||
    pathname.startsWith("/assets/")
  ) {
    return false;
  }
  return PRODUCT_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export const SEO_CONTENT_DATES = {
  "/": "2026-12-29",
  "/pricing": "2026-12-29",
  "/help": "2026-12-29",
  "/trust": "2026-12-29",
  "/about": "2026-12-29",
  "/privacy": "2026-12-19",
  "/terms": "2026-08-21",
  "/refund": "2026-11-28",
  "/cookies": "2026-08-21",
  "/kvkk": "2026-08-21",
  "/disclaimer": "2026-08-21",
  "/delete-account": "2026-08-22",
} as const;
