import { describe, expect, it } from "vitest";
import {
  COOKIES_VERSION,
  LEGAL_ENTITY,
  PAYMENT_BUYER_TERMS_URL,
  PRIVACY_VERSION,
  TERMS_VERSION,
} from "@/lib/legal/constants";
import { TERMS_DOCUMENT } from "@/lib/legal/documents/terms";
import { TERMS_DOCUMENT_TR } from "@/lib/legal/documents/terms-tr";
import { PRIVACY_DOCUMENT } from "@/lib/legal/documents/privacy";
import { PRIVACY_DOCUMENT_TR } from "@/lib/legal/documents/privacy-tr";
import { COOKIES_DOCUMENT } from "@/lib/legal/documents/cookies";
import { COOKIES_DOCUMENT_TR } from "@/lib/legal/documents/cookies-tr";
import { MEDICAL_DISCLAIMER_DOCUMENT } from "@/lib/legal/documents/medical-disclaimer";
import { MEDICAL_DISCLAIMER_DOCUMENT_TR } from "@/lib/legal/documents/medical-disclaimer-tr";
import { SEO_INDEXABLE_PATHS } from "@/lib/seo/policy";
import { buildSitemap } from "@/lib/seo/sitemap";

describe("legal document pack v2", () => {
  it("bumps versions for re-consent", () => {
    expect(TERMS_VERSION).toBe("2.2.0");
    expect(PRIVACY_VERSION).toBe("2026-12-29");
    expect(COOKIES_VERSION).toBe("2026-12-29");
  });

  it("keeps English Terms as controlling with Creem MoR and 16+", () => {
    const blob = JSON.stringify(TERMS_DOCUMENT);
    expect(blob).toContain(LEGAL_ENTITY);
    expect(blob).toContain("Merchant of Record");
    expect(blob).toContain("16");
    expect(blob).toContain(PAYMENT_BUYER_TERMS_URL);
    expect(blob).toMatch(/not a healthcare provider/i);
  });

  it("mirrors TR Terms section ids to English", () => {
    const enIds = TERMS_DOCUMENT.sections.map((s) => s.id);
    const trIds = TERMS_DOCUMENT_TR.sections.map((s) => s.id);
    expect(trIds).toEqual(enIds);
  });

  it("keeps the Turkish privacy policy and disclaimer section by section like the English", () => {
    const ids = (doc: { sections: { id: string; blocks: { type: string }[] }[] }) =>
      doc.sections.map((x) => [x.id, x.blocks.map((b) => b.type)]);
    expect(ids(PRIVACY_DOCUMENT_TR)).toEqual(ids(PRIVACY_DOCUMENT));
    expect(ids(MEDICAL_DISCLAIMER_DOCUMENT_TR)).toEqual(ids(MEDICAL_DISCLAIMER_DOCUMENT));
    expect(ids(COOKIES_DOCUMENT_TR)).toEqual(ids(COOKIES_DOCUMENT));
    const blob = JSON.stringify(PRIVACY_DOCUMENT);
    expect(blob).toContain("support@kaifyai.org");
    expect(blob).not.toContain("privacy@kaifyai.org");
    expect(blob).not.toContain("Turkey");
  });

  it("says that live form check video stays on the device", () => {
    expect(JSON.stringify(PRIVACY_DOCUMENT)).toMatch(/live form check[^"]*not recorded[^"]*not sent/i);
  });

  it("documents cookie inventory essentials", () => {
    const blob = JSON.stringify(COOKIES_DOCUMENT);
    expect(blob).toContain("kaify_csrf");
    expect(blob).toContain("kaify_cookie_consent");
    expect(blob).toContain("Creem Checkout");
  });

  it("publishes the medical disclaimer", () => {
    expect(MEDICAL_DISCLAIMER_DOCUMENT.title).toMatch(/Medical/i);
  });

  it("indexes /disclaimer in sitemap", () => {
    expect(SEO_INDEXABLE_PATHS).toContain("/disclaimer");
    const urls = buildSitemap().map((e) => e.url);
    expect(urls.some((u) => u.endsWith("/disclaimer"))).toBe(true);
  });

  it("indexes the Play account-deletion URL", () => {
    expect(SEO_INDEXABLE_PATHS).toContain("/delete-account");
    const blob = JSON.stringify(PRIVACY_DOCUMENT);
    expect(blob).toContain("https://kaifyai.org/delete-account");
    const urls = buildSitemap().map((e) => e.url);
    expect(urls.some((u) => u.endsWith("/delete-account"))).toBe(true);
  });
});
