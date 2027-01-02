import type { ReactNode } from "react";
import { LANG_WAIT_MS } from "@/lib/i18n/lang-boot";
import { LANG_WAIT_CLASS } from "@/lib/i18n/lang-wait";
import { pageTexts, type PAGE_TEXTS } from "@/lib/i18n/page-texts";
import { LangProvider } from "@/lib/lang-context";
import type { LangCode } from "@/lib/lang-context-types";

/**
 * A page written in this language by the server. The first script of the
 * document (lang-boot.ts) hides pages that still wait for their texts; this one
 * runs right after it and shows the page, unless the reader wants another
 * language than the server thought.
 */
export async function PageLanguage({
  lang,
  page,
  nonce,
  children,
}: {
  lang: LangCode;
  page: keyof typeof PAGE_TEXTS;
  nonce?: string;
  children: ReactNode;
}) {
  const script = `(function(){var d=document.documentElement,c=d.classList,w="${LANG_WAIT_CLASS}";if(d.lang==="${lang}"){c.remove(w);d.dataset.written=d.lang}else{c.add(w);setTimeout(function(){c.remove(w)},${LANG_WAIT_MS})}})()`;
  return (
    <>
      <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: script }} />
      <LangProvider initialLang={lang} texts={await pageTexts(lang, page)}>
        {children}
      </LangProvider>
    </>
  );
}
