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
import { COOKIES_DOCUMENT } from "@/lib/legal/documents/cookies";
import { MEDICAL_DISCLAIMER_DOCUMENT } from "@/lib/legal/documents/medical-disclaimer";
import { SUBSCRIPTION_DISCLOSURES } from "@/lib/legal/subscription-disclosures";
import { SEO_INDEXABLE_PATHS } from "@/lib/seo/policy";
import { buildSitemap } from "@/lib/seo/sitemap";

describe("legal document pack v2", () => {
  it("bumps versions for re-consent", () => {
    expect(TERMS_VERSION).toBe("2.1.0");
    expect(PRIVACY_VERSION).toBe("2026-08-22");
    expect(COOKIES_VERSION).toBe("2026-08-21");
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

  it("keeps Privacy global and lists the providers that receive data", () => {
    const blob = JSON.stringify(PRIVACY_DOCUMENT);
    expect(blob).toContain("Global English");
    expect(blob).toContain("independent controller");
    expect(blob).toContain("DeepSeek");
    expect(blob).toContain("Upstash");
    expect(blob).toContain("Türkiye");
    expect(blob).not.toContain("Turkey");
    expect(blob).not.toContain("veri sorumlusu");
    // K-064: these receive personal data, so the policy must name them
    // (full inventory check: tests/compliance/privacy-recipients.test.ts).
    expect(blob).toContain("Sender.net");
    expect(blob).toContain("reCAPTCHA");
    expect(blob).toContain("Firebase");
    expect(blob).toContain("support@kaifyai.org");
    expect(blob).not.toContain("privacy@kaifyai.org");
  });

  it("documents cookie inventory essentials", () => {
    const blob = JSON.stringify(COOKIES_DOCUMENT);
    expect(blob).toContain("kaify_csrf");
    expect(blob).toContain("kaify_cookie_consent");
    expect(blob).toContain("Creem Checkout");
  });

  it("publishes medical disclaimer and subscription short-form", () => {
    expect(MEDICAL_DISCLAIMER_DOCUMENT.title).toMatch(/Medical/i);
    expect(SUBSCRIPTION_DISCLOSURES.pricingNearCta.en).toMatch(/Creem/);
    expect(SUBSCRIPTION_DISCLOSURES.paymentLinks.buyerTerms).toBe(
      PAYMENT_BUYER_TERMS_URL,
    );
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
