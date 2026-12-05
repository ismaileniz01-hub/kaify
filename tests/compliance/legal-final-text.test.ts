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
import { COOKIES_DOCUMENT } from "@/lib/legal/documents/cookies";
import { COOKIES_DOCUMENT_TR } from "@/lib/legal/documents/cookies-tr";
import { MEDICAL_DISCLAIMER_DOCUMENT } from "@/lib/legal/documents/medical-disclaimer";
import { REFUND_DOCUMENT } from "@/lib/legal/documents/refund";
import { REFUND_DOCUMENT_TR } from "@/lib/legal/documents/refund-tr";

const DOCS = {
  TERMS_DOCUMENT,
  TERMS_DOCUMENT_TR,
  PRIVACY_DOCUMENT,
  COOKIES_DOCUMENT,
  COOKIES_DOCUMENT_TR,
  MEDICAL_DISCLAIMER_DOCUMENT,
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
    // K-064: the privacy recipients list must disclose Paddle (supporter-pack
    // checkout, ProfitWell). That one entry is the only place it may appear.
    const withoutRecipientEntry = JSON.stringify(doc).replace(/"Paddle — [^"]*"/g, "");
    expect(withoutRecipientEntry).not.toMatch(/Paddle|paddle.(net|com)/);
  });

  it("Terms disclaim affiliation with AI model providers and rule out companion use", () => {
    const en = JSON.stringify(TERMS_DOCUMENT);
    expect(en).toMatch(/not affiliated with, endorsed by, or sponsored by Google, DeepSeek/);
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
