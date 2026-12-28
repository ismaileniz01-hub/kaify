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
      <CookiePreferencesButton className="s-btn s-btn--quiet s-btn--small" />
      <LegalDocumentContent
        document={lang === "tr" ? COOKIES_DOCUMENT_TR : COOKIES_DOCUMENT}
        lang={lang === "tr" ? "tr" : "en"}
      />
    </>
  );
}
