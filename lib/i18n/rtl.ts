import type { LangCode } from "@/lib/lang-context-types";

/** Right-to-left languages: the document direction must flip for these. */
const RTL_LANGS: ReadonlySet<LangCode> = new Set<LangCode>(["ar", "he", "fa", "ur"]);

export function isRtlLang(code: LangCode): boolean {
  return RTL_LANGS.has(code);
}
