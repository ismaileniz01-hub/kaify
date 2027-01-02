import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { PageLanguage } from "@/components/i18n/PageLanguage";
import { isLangCode } from "@/lib/i18n/request-lang";
import { REVIEWED_LANG_CODES } from "@/lib/i18n/reviewed-locales";

/**
 * The public pages, written in the reader's language. Nobody sees this address:
 * middleware answers "/pricing" with "/l/tr/pricing" (lib/i18n/written-pages.ts).
 * The languages Kaify opens in by itself are built in advance, the others on
 * their first visit.
 */
export function generateStaticParams() {
  return REVIEWED_LANG_CODES.filter((lang) => lang !== "en").map((lang) => ({ lang }));
}

export default async function WrittenLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!isLangCode(lang) || lang === "en") notFound();
  return (
    <PageLanguage lang={lang} page="marketing">
      {children}
    </PageLanguage>
  );
}
