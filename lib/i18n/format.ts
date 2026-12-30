import type { LangCode } from "@/lib/lang-context-types";
import { ownDate } from "@/lib/i18n/own-dates";

export type LocaleTranslator = (
  key: string,
  params?: Record<string, string | number>,
) => string;

/** Chrome does not know these languages; the neighbour writes numbers the same way. */
const NUMBERS_LIKE: Partial<Record<LangCode, string>> = { be: "uk", is: "da", mk: "sr", mt: "en", yo: "en" };
/** ... and times: 24 hours with a colon. */
const TIMES_LIKE: Partial<Record<LangCode, string>> = { be: "uk", is: "sv", mk: "sr", mt: "en-GB", yo: "en-GB" };

/** The locale to give to Intl for numbers. Dates go through formatDate. */
export function localeFor(lang: LangCode): string {
  return NUMBERS_LIKE[lang] ?? lang;
}

export function formatNumber(
  value: number,
  lang: LangCode,
  options?: Intl.NumberFormatOptions,
): string {
  return new Intl.NumberFormat(localeFor(lang), options).format(value);
}

export function formatCurrency(
  value: number,
  lang: LangCode,
  currency = "USD",
): string {
  return new Intl.NumberFormat(localeFor(lang), {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatDate(
  value: string | number | Date,
  lang: LangCode,
  options?: Intl.DateTimeFormatOptions,
): string {
  const date = new Date(value);
  return ownDate(date, lang, options) ?? date.toLocaleDateString(TIMES_LIKE[lang] ?? lang, options);
}

/** Dates like "8. 1. 2027." already end a sentence; keep one full stop. */
export function singleStop(text: string): string {
  return text.replace(/\.{2}(?!\.)/g, ".");
}

export function formatTime(
  value: string | number | Date,
  lang: LangCode,
  options: Intl.DateTimeFormatOptions = {
    hour: "2-digit",
    minute: "2-digit",
  },
): string {
  return new Date(value).toLocaleTimeString(TIMES_LIKE[lang] ?? lang, options);
}

export function formatDateTime(
  value: string | number | Date,
  lang: LangCode,
  options?: Intl.DateTimeFormatOptions,
): string {
  return new Date(value).toLocaleString(TIMES_LIKE[lang] ?? lang, options);
}

export function formatInboxTime(
  iso: string,
  lang: LangCode,
  t: LocaleTranslator,
  now = new Date(),
): string {
  const date = new Date(iso);
  const diffHours = (now.getTime() - date.getTime()) / (1000 * 60 * 60);
  if (diffHours < 24) {
    return formatTime(date, lang);
  }
  if (diffHours < 48) return t("common.yesterday");
  return formatDate(date, lang, {
    weekday: "short",
    day: "numeric",
  });
}

export function formatRelativeShort(
  iso: string,
  lang: LangCode,
  t: LocaleTranslator,
  now = Date.now(),
): string {
  const diff = now - new Date(iso).getTime();
  const min = Math.floor(diff / 60_000);
  if (min < 1) return t("common.relative.now");
  if (min < 60) return t("common.relative.minutes", { count: min });
  const hr = Math.floor(min / 60);
  if (hr < 24) return t("common.relative.hours", { count: hr });
  const day = Math.floor(hr / 24);
  if (day < 7) return t("common.relative.days", { count: day });
  return formatDate(iso, lang, { month: "short", day: "numeric" });
}
