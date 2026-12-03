const PROBE_ORIGIN = "https://same-origin.invalid";

/**
 * Same-origin path only. Blocks protocol-relative and backslash forms, and
 * control characters: URL parsers drop tab/newline, so "/\t/evil.com" would
 * become "//evil.com" (K-089). The result is the path as a URL parser reads it.
 */
export function sanitizeAuthRedirect(
  next: string | null | undefined,
  fallback = "/welcome",
): string {
  if (!next) return fallback;
  if (/[\u0000-\u001f\u007f\\]/.test(next)) return fallback;
  if (!next.startsWith("/") || next.startsWith("//")) return fallback;
  try {
    const url = new URL(next, PROBE_ORIGIN);
    if (url.origin !== PROBE_ORIGIN) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}

export type AuthMode = "signin" | "signup";

export function parseAuthMode(value: string | null | undefined): AuthMode {
  return value === "signup" ? "signup" : "signin";
}
