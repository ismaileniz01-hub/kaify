"use client";

import { LegalDocumentContent } from "@/components/legal/LegalDocumentContent";
import { MEDICAL_DISCLAIMER_DOCUMENT } from "@/lib/legal/documents/medical-disclaimer";
import { MEDICAL_DISCLAIMER_DOCUMENT_TR } from "@/lib/legal/documents/medical-disclaimer-tr";
import { useLang } from "@/lib/lang-context";

export function MedicalDisclaimerContent() {
  const { lang } = useLang();
  return (
    <LegalDocumentContent
      document={lang === "tr" ? MEDICAL_DISCLAIMER_DOCUMENT_TR : MEDICAL_DISCLAIMER_DOCUMENT}
      lang={lang === "tr" ? "tr" : "en"}
    />
  );
}
