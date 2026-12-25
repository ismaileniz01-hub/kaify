import { cookies, headers } from "next/headers";
import { acceptLanguageTags } from "@/lib/i18n/accept-language";
import { detectLangFromTags } from "@/lib/i18n/detect-lang";
import { SUPPORTED_LOCALES } from "@/lib/i18n/dictionary";
import type { LangCode } from "@/lib/lang-context-types";

/**
 * The language to render a signed-in page in: what this browser used last
 * (cookie written by LangProvider), else what it asks for.
 */
export async function requestLang(): Promise<LangCode> {
  const stored = (await cookies()).get("kaify-lang")?.value;
  if (stored && (SUPPORTED_LOCALES as readonly string[]).includes(stored)) {
    return stored as LangCode;
  }
  return detectLangFromTags(acceptLanguageTags((await headers()).get("accept-language")));
}
