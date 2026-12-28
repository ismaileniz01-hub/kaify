import { LOCALE_PICKER_OPTIONS, type LocalePickerOption } from "@/lib/i18n/locale-picker";

export type ReviewedLangOption = LocalePickerOption;

/**
 * Languages that Kaify may open in by itself. Since 2026-12-28 that is every
 * shipped language: each one is translated in full, with a hand-written
 * glossary for the words people see most (docs/i18n/terminology.md).
 */
export const REVIEWED_LANG_OPTIONS: readonly ReviewedLangOption[] = LOCALE_PICKER_OPTIONS;

export const REVIEWED_LANG_CODES = REVIEWED_LANG_OPTIONS.map((o) => o.code);

/** Smallest share of texts that must be translated in every language. */
export const LOCALE_MIN_TRANSLATED_RATIO = 0.95;

/**
 * Public HTML is not locale-prefixed. Crawlers index English canonical URLs.
 * Product UI locales (picker) are independent of SEO_INDEXABLE.
 */
export const SEO_PUBLIC_HTML_LANG = "en" as const;
export const SEO_HREFLANG_STRATEGY = "single_canonical_public_language" as const;
