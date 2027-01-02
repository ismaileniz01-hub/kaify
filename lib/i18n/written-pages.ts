import type { LangCode } from "@/lib/lang-context-types";

/** Where the public pages live in every language but English (app/(marketing)/l/[lang]). */
const PREFIX = "/l/";

/** Marks a request that the middleware itself sent to the inner address. */
export const WRITTEN_HEADER = "x-kaify-written";

/** Public pages that the server writes in the reader's language. */
export const WRITTEN_PATHS = [
  "/",
  "/pricing",
  "/checkout",
  "/checkout/trial",
  "/privacy",
  "/terms",
  "/refund",
  "/cookies",
  "/kvkk",
  "/disclaimer",
  "/delete-account",
] as const;

/** The page to answer with, or null when the address itself is right. */
export function writtenPath(pathname: string, lang: LangCode): string | null {
  if (lang === "en" || !(WRITTEN_PATHS as readonly string[]).includes(pathname)) return null;
  return `${PREFIX}${lang}${pathname === "/" ? "" : pathname}`;
}

/** Somebody typed the inner address: the public one, else null. */
export function publicPath(pathname: string): string | null {
  if (!pathname.startsWith(PREFIX)) return null;
  const path = pathname.slice(PREFIX.length).replace(/^[^/]*/, "") || "/";
  return (WRITTEN_PATHS as readonly string[]).includes(path) ? path : "/";
}
