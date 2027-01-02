/**
 * Payment-provider review (2026-11-28): published legal pages must contain
 * final text only — no drafting markers — and the Terms must carry an
 * acceptable-use policy for the AI coaching and content-generation features,
 * including NSFW use.
 */
import { describe, expect, it } from "vitest";
import { TERMS_DOCUMENT } from "@/lib/legal/documents/terms";
import { TERMS_DOCUMENT_TR } from "@/lib/legal/documents/terms-tr";
import { PRIVACY_DOCUMENT } from "@/lib/legal/documents/privacy";
import { PRIVACY_DOCUMENT_TR } from "@/lib/legal/documents/privacy-tr";
import { COOKIES_DOCUMENT } from "@/lib/legal/documents/cookies";
import { COOKIES_DOCUMENT_TR } from "@/lib/legal/documents/cookies-tr";
import { MEDICAL_DISCLAIMER_DOCUMENT } from "@/lib/legal/documents/medical-disclaimer";
import { MEDICAL_DISCLAIMER_DOCUMENT_TR } from "@/lib/legal/documents/medical-disclaimer-tr";
import { REFUND_DOCUMENT } from "@/lib/legal/documents/refund";
import { REFUND_DOCUMENT_TR } from "@/lib/legal/documents/refund-tr";

const DOCS = {
  TERMS_DOCUMENT,
  TERMS_DOCUMENT_TR,
  PRIVACY_DOCUMENT,
  PRIVACY_DOCUMENT_TR,
  COOKIES_DOCUMENT,
  COOKIES_DOCUMENT_TR,
  MEDICAL_DISCLAIMER_DOCUMENT,
  MEDICAL_DISCLAIMER_DOCUMENT_TR,
  REFUND_DOCUMENT,
  REFUND_DOCUMENT_TR,
};

const DRAFT_MARKERS =
  /LEGAL REVIEW|COUNSEL|LEGAL_FACTS|LEGAL_IMPLEMENTATION|CONFIRM_WITH|PROVISIONAL|placeholder|TODO|HUKUKİ İNCELEME|MÜŞAVİR|müşavir|\[[A-ZÇĞİÖŞÜ _]{4,}\]/;

describe("published legal documents", () => {
  it.each(Object.entries(DOCS))("%s has no drafting markers", (_name, doc) => {
    const blob = JSON.stringify(doc);
    expect(blob.match(DRAFT_MARKERS)?.[0] ?? null).toBeNull();
  });

  it.each(Object.entries(DOCS))("%s names Creem, not Paddle, as payment provider", (_name, doc) => {
    expect(JSON.stringify(doc)).not.toMatch(/Paddle|paddle.(net|com)/);
  });

  it("Terms disclaim affiliation with AI model providers and rule out companion use", () => {
    const en = JSON.stringify(TERMS_DOCUMENT);
    expect(en).toMatch(/not affiliated with, endorsed by, or sponsored by any AI model provider/);
    expect(en).toMatch(/companion/);
    expect(JSON.stringify(TERMS_DOCUMENT_TR)).toMatch(/bağımsız bir üründür/);
  });

  it.each([
    ["en", TERMS_DOCUMENT],
    ["tr", TERMS_DOCUMENT_TR],
  ] as const)("Terms (%s) prohibit NSFW and harmful use of AI features", (_lang, doc) => {
    const aup = doc.sections.find((s) => s.id === "acceptable-use");
    expect(aup).toBeDefined();
    const text = JSON.stringify(aup);
    expect(text).toContain("9.2");
    expect(text).toContain("NSFW");
    for (const needle of [/porno/i, /nud|çıplak/i, /minor|reşit olmayan/i, /deepfake/i, /self-harm|kendine zarar/i, /steroid/i, /jailbreak/i]) {
      expect(text).toMatch(needle);
    }
  });
});
