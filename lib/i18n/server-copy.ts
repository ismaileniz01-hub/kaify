/**
 * Fixed sentences the server itself writes into a chat (never paid AI calls).
 * English and Turkish, and a few more languages, live next to the code that
 * uses them; every other language comes from server-copy.json. A missing
 * language or key falls back to the English text of the caller.
 */
import { resolveLocale } from "@/lib/i18n/dictionary";
import COPY from "@/lib/i18n/copy/server.json";

const TEXTS = COPY as Record<string, Record<string, string>>;

export function serverCopy(
  locale: string | null | undefined,
  key: string,
  values?: Record<string, string | number>,
): string | null {
  const text = TEXTS[resolveLocale(locale)]?.[key];
  if (!text) return null;
  if (!values) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in values ? String(values[name]) : whole,
  );
}
