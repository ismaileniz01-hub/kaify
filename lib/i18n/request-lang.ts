import { detectLangFromTags } from "@/lib/i18n/detect-lang";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";
import type { LangCode } from "@/lib/lang-context-types";

export const LANG_COOKIE = "kaify-lang";

export function isLangCode(value: string | null | undefined): value is LangCode {
  return (SUPPORTED_LOCALES as readonly string[]).includes(value ?? "");
}

/** "tr-TR,tr;q=0.9,en;q=0.8" in the order the reader prefers. */
function acceptedTags(header: string): string[] {
  return header
    .split(",")
    .map((part) => {
      const [tag = "", ...rest] = part.trim().split(";");
      const q = rest.map((r) => /^\s*q=([\d.]+)/.exec(r)?.[1]).find(Boolean);
      return { tag, q: q === undefined ? 1 : Number(q) };
    })
    .filter(({ tag, q }) => tag && tag !== "*" && q > 0)
    .sort((a, b) => b.q - a.q)
    .map(({ tag }) => tag);
}

/**
 * The language a request will be read in, by the rules of the browser side
 * (lang-boot.ts, LangProvider): the reader's own choice, else the device.
 */
export function langFromRequest(cookie: string | null | undefined, acceptLanguage: string | null | undefined): LangCode {
  const chosen = cookie ? decodeURIComponentSafe(cookie) : "";
  if (isLangCode(chosen)) return chosen;
  return detectLangFromTags(acceptedTags(acceptLanguage ?? ""));
}

function decodeURIComponentSafe(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return "";
  }
}
