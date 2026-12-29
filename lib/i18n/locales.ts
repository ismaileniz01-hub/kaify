/** All locale file codes that exist under `lib/lang/`. Keep in sync with LANG_OPTIONS. */
export const SUPPORTED_LOCALES = [
  "tr", "en", "de", "fr", "es", "es-mx", "es-ar", "it", "pt", "nl",
  "ru", "pl", "ro", "el", "sv", "cs", "hu", "uk", "da", "no",
  "fi", "lt", "lv", "et", "sk", "sl", "hr", "bg", "sr", "is",
  "mt", "sq", "bs", "mk", "be", "lb", "kk", "uz", "az",
  "ar", "he", "fa", "ur", "af", "yo",
  "hi", "zh-CN", "ja", "ko", "vi", "th", "id", "ms", "bn",
] as const;

export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];
