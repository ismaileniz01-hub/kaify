import { isRtlLang } from "@/lib/i18n/rtl";
import type { LangCode } from "@/lib/lang-context-types";

/**
 * The static root says <html lang="en" dir="ltr">. This runs before the first
 * paint, so a right-to-left page does not flip after it is shown.
 */
export function HtmlLangScript({ lang, nonce }: { lang: LangCode; nonce?: string }) {
  if (lang === "en") return null;
  const code = `document.documentElement.lang=${JSON.stringify(lang)};document.documentElement.dir=${JSON.stringify(isRtlLang(lang) ? "rtl" : "ltr")}`;
  return <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: code }} />;
}
