import { isPlaceholderCopy } from "@/lib/i18n/detect-lang";
import { isRtlLang, keepLeftToRight } from "@/lib/i18n/text-direction";
import type { LangCode } from "@/lib/lang-context-types";
import en from "@/lib/lang/en.json";

type Texts = Record<string, string>;

/**
 * The texts a public page shows before anything is clicked. The server writes
 * them into the page, so a phone can paint it in the reader's language without
 * waiting for the whole dictionary (35 KB). The rest comes when the page is up.
 * tests/unit/page-texts.test.ts checks that no text of these pages is missing.
 */
export const PAGE_TEXTS = {
  marketing: /^(analytics|landing|pricing|legal|cookies|nav|checkout|delete_account)\.|^(analysis|goals|streak|home|limit|login|membership|myaccount|common|errors)\.(?=\w+$)|^login\.kai\.renew$/,
  auth: /^(signup|login|auth|onboarding|goals|consent|cookies|legal|nav|common)\.|^landing\.(nav|footer|hero|coaches)\.|^(membership\.title|myaccount\.sign_out|checkout\.terms_consent)$/,
  missing: /^error\.not_found\.|^a11y\./,
} as const;

/** Server only. English needs none: it is part of the page's own code. */
export async function pageTexts(lang: LangCode, page: keyof typeof PAGE_TEXTS): Promise<Texts | undefined> {
  if (lang === "en") return undefined;
  const all = (await import(`@/lib/lang/${lang}.json`)).default as Texts;
  const english = en as Texts;
  const texts: Texts = {};
  for (const [key, original] of Object.entries(english)) {
    if (!PAGE_TEXTS[page].test(key)) continue;
    const text = isPlaceholderCopy(all[key]) ? original : all[key]!;
    // English is already in the page's code; only mirrored pages mark it.
    if (text !== original) texts[key] = text;
    else if (isRtlLang(lang) && keepLeftToRight(original) !== original) texts[key] = keepLeftToRight(original);
  }
  return texts;
}
