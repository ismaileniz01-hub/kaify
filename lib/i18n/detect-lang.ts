import type { LangCode } from "@/lib/lang-context-types";
import { DEVICE_TAG_ALIASES } from "@/lib/i18n/device-tags";
import { REVIEWED_LANG_CODES } from "@/lib/i18n/reviewed-locales";

const PLACEHOLDER_COPY = new Set(["", "UNSUPPORTED_LANG"]);

export function isPlaceholderCopy(value: string | undefined): boolean {
  if (value === undefined) return true;
  return PLACEHOLDER_COPY.has(value.trim());
}

export function normalizeLangTag(raw: string): string {
  return raw.trim().replaceAll("_", "-").toLowerCase();
}

/**
 * Map device / Accept-Language tags onto the languages Kaify opens in by itself.
 * Stored user choice is applied separately and always wins.
 */
export function detectLangFromTags(
  languages: readonly string[],
  allowed: readonly string[] = REVIEWED_LANG_CODES,
): LangCode {
  const byTag = new Map(allowed.map((code) => [code.toLowerCase(), code as LangCode]));

  for (const raw of languages) {
    if (!raw?.trim()) continue;
    const tag = normalizeLangTag(raw);
    const prefix = tag.split("-")[0] ?? "";
    const found =
      byTag.get(tag) ??
      byTag.get(prefix) ??
      byTag.get((DEVICE_TAG_ALIASES[prefix] ?? "").toLowerCase());
    if (found) return found;
  }

  return "en";
}

/**
 * The first language of the device that is translated well enough to be picked
 * without asking (K-076). The others stay a choice in the picker.
 */
export function detectLangFromNavigator(
  languages?: readonly string[],
): LangCode {
  const list =
    languages ??
    (typeof navigator === "undefined"
      ? []
      : navigator.languages?.length
        ? navigator.languages
        : navigator.language
          ? [navigator.language]
          : []);
  return detectLangFromTags(list, REVIEWED_LANG_CODES);
}

/** The login mails are written in every language of the app. */
export function otpLocaleForLang(lang: LangCode): LangCode {
  return lang;
}
