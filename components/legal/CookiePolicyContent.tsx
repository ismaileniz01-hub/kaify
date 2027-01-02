"use client";

import { LegalDocumentContent } from "@/components/legal/LegalDocumentContent";
import { COOKIES_DOCUMENT } from "@/lib/legal/documents/cookies";
import { COOKIES_DOCUMENT_TR } from "@/lib/legal/documents/cookies-tr";
import { useLang } from "@/lib/lang-context";
import { CookiePreferencesButton } from "@/components/consent/CookiePreferencesButton";

export function CookiePolicyContent() {
  const { lang } = useLang();
  return (
    <>
      <CookiePreferencesButton className="mb-6 rounded-full border border-white/15 px-4 py-2 text-sm text-zinc-200 hover:bg-white/5" />
      <LegalDocumentContent
        document={lang === "tr" ? COOKIES_DOCUMENT_TR : COOKIES_DOCUMENT}
      lang={lang === "tr" ? "tr" : "en"}
      />
    </>
  );
}
