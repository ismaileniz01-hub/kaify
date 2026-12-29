import { CSP_REPORT_GROUP, CSP_REPORT_PATH } from "@/lib/security/csp-report";
import { NATIVE_ENTRY_BOOT_CSP_HASH } from "@/lib/native/native-entry-boot";
import { LANG_BOOT_CSP_HASH } from "@/lib/i18n/lang-boot-hash";
import { filmsOrigin } from "@/lib/storage/films-origin";

/** Builds a per-request Content-Security-Policy with a cryptographic nonce. */
export function isLegalContentPath(pathname: string): boolean {
  return (
    pathname === "/privacy" ||
    pathname === "/terms" ||
    pathname === "/cookies" ||
    pathname.startsWith("/privacy/") ||
    pathname.startsWith("/terms/") ||
    pathname.startsWith("/cookies/")
  );
}

/**
 * @param nonce Per-request nonce for dynamic (authenticated product) pages.
 *   Pass `null` for statically prerendered marketing/legal pages: their HTML is
 *   built once and served from cache, so it cannot carry a per-request nonce.
 *   Those pages render no user-controlled content, so inline scripts are allowed
 *   there instead of re-rendering every page on every request.
 */
export function buildContentSecurityPolicy(
  nonce: string | null,
  options?: { legalEmbed?: boolean },
): string {
  const styleSrc = options?.legalEmbed
    ? ["style-src", "'self'", "'unsafe-inline'", "https://app.termly.io"].join(" ")
    : ["style-src", "'self'", "'unsafe-inline'"].join(" ");

  const scriptBase = [
    "script-src",
    "'self'",
    // Static pages: no nonce and no hash — browsers ignore 'unsafe-inline'
    // whenever a nonce or hash source is present in the same directive.
    ...(nonce
      ? [`'nonce-${nonce}'`, `'${NATIVE_ENTRY_BOOT_CSP_HASH}'`, `'${LANG_BOOT_CSP_HASH}'`, "'strict-dynamic'"]
      : ["'unsafe-inline'"]),
    // Product pages start the pose model (WebAssembly) for the live form check.
    ...(nonce ? ["'wasm-unsafe-eval'"] : []),
    // next dev (React Refresh) evaluates modules; never present in production builds.
    ...(process.env.NODE_ENV === "development" ? ["'unsafe-eval'"] : []),
    "https://www.google.com",
    "https://www.gstatic.com",
    "https://cdn.sender.net",
    "https://*.sender.net",
  ];
  const scriptSrc = options?.legalEmbed
    ? [...scriptBase, "https://app.termly.io"].join(" ")
    : scriptBase.join(" ");

  const directives = [
    "default-src 'self'",
    scriptSrc,
    styleSrc,
    "img-src 'self' data: blob: https://*.supabase.co https://flagcdn.com",
    "font-src 'self'",
    // The exercise films are played from their storage bucket.
    ["media-src", "'self'", "blob:", filmsOrigin()].filter(Boolean).join(" "),
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    [
      "connect-src",
      "'self'",
      "https://api.sender.net",
      "https://cdn.sender.net",
      "https://www.google.com",
      "https://*.google.com",
      "wss://*.google.com",
      "https://*.gstatic.com",
      "https://*.supabase.co",
      "wss://*.supabase.co",
      "https://*.ingest.sentry.io",
      "https://*.ingest.us.sentry.io",
      "https://*.ingest.de.sentry.io",
    ].join(" "),
    [
      "frame-src",
      "https://www.google.com",
      "https://recaptcha.google.com",
      "https://app.termly.io",
    ].join(" "),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
    `report-uri ${CSP_REPORT_PATH}`,
    `report-to ${CSP_REPORT_GROUP}`,
  ];
  return directives.join("; ");
}

/** Reporting-Endpoints (modern) — pair with report-uri for Safari/Firefox. */
export function buildCspReportingEndpoints(): string {
  return `${CSP_REPORT_GROUP}="${CSP_REPORT_PATH}"`;
}

export function generateCspNonce(): string {
  const buffer = new Uint8Array(16);
  crypto.getRandomValues(buffer);
  return btoa(String.fromCharCode(...buffer));
}
