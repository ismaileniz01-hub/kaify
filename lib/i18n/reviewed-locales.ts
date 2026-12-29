import { LOCALE_PICKER_OPTIONS, type LocalePickerOption } from "@/lib/i18n/locale-picker";

export type ReviewedLangOption = LocalePickerOption;

/**
 * Languages that Kaify opens in by itself. A language may only be here when at
 * least LOCALE_MIN_TRANSLATED_RATIO of its texts are translated, so that nobody
 * lands on half-English screens unasked (tests/compliance/i18n-quality).
 */
const REVIEWED: readonly string[] = ["tr", "en", "de", "fr", "es", "es-mx", "es-ar", "it", "pt", "ar", "ja", "ru", "zh-CN", "ko", "pl", "nl", "id", "uk", "sv", "no", "da", "ro", "cs", "sk", "sl", "hr", "bs", "sr", "bg", "mk", "be", "hu", "fi", "et", "lt", "lv", "el", "sq", "is", "lb", "mt", "af", "az", "kk", "uz", "vi", "th", "ms", "fa", "he", "ur", "hi", "bn", "yo"];

export const REVIEWED_LANG_OPTIONS: readonly ReviewedLangOption[] = LOCALE_PICKER_OPTIONS.filter(
  (option) => REVIEWED.includes(option.code),
);

export const REVIEWED_LANG_CODES = REVIEWED_LANG_OPTIONS.map((o) => o.code);

/** The share of texts that must be translated in every language (without the admin panel). */
export const LOCALE_MIN_TRANSLATED_RATIO = 0.95;

/**
 * Public HTML is not locale-prefixed. Crawlers index English canonical URLs.
 * Product UI locales (picker) are independent of SEO_INDEXABLE.
 */
export const SEO_PUBLIC_HTML_LANG = "en" as const;
export const SEO_HREFLANG_STRATEGY = "single_canonical_public_language" as const;
