import type { ReactNode } from "react";
import { HtmlLangScript } from "@/components/i18n/HtmlLangScript";
import { RequestLangProvider } from "@/components/i18n/RequestLangProvider";
import { MARKETING_LANGS } from "@/lib/i18n/marketing-rewrites.mjs";
import type { LangCode } from "@/lib/lang-context-types";

export const dynamicParams = false;

export function generateStaticParams() {
  return MARKETING_LANGS.map((lang) => ({ lang }));
}

/** Prerendered copies of the public pages, one per finished language. */
export default async function MarketingLangLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const lang = (await params).lang as LangCode;
  return (
    <>
      <HtmlLangScript lang={lang} />
      <RequestLangProvider lang={lang}>{children}</RequestLangProvider>
    </>
  );
}
