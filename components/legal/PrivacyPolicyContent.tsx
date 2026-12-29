"use client";

import { LegalDocumentContent } from "@/components/legal/LegalDocumentContent";
import { PRIVACY_DOCUMENT } from "@/lib/legal/documents/privacy";
import { PRIVACY_DOCUMENT_TR } from "@/lib/legal/documents/privacy-tr";
import { useLang } from "@/lib/lang-context";

export function PrivacyPolicyContent() {
  const { lang } = useLang();
  return (
    <LegalDocumentContent
      document={lang === "tr" ? PRIVACY_DOCUMENT_TR : PRIVACY_DOCUMENT}
      lang={lang === "tr" ? "tr" : "en"}
    />
  );
}
