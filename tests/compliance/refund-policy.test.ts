import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { REFUND_DOCUMENT } from "@/lib/legal/documents/refund";
import { REFUND_DOCUMENT_TR } from "@/lib/legal/documents/refund-tr";
import { SEO_INDEXABLE_PATHS, isMarketingPath } from "@/lib/seo/policy";
import appEn from "@/lib/lang/en.json";
import siteEn from "@/lib/lang/site/en.json";
import siteTr from "@/lib/lang/site/tr.json";
import appTr from "@/lib/lang/tr.json";

const text = (doc: typeof REFUND_DOCUMENT) =>
  doc.sections
    .flatMap((s) => [s.title, ...s.blocks.flatMap((b) => (b.type === "p" ? [b.text] : b.items))])
    .join("\n");

describe("refund policy", () => {
  it("is a public, indexable legal page linked from the footer", () => {
    expect(SEO_INDEXABLE_PATHS).toContain("/refund");
    expect(isMarketingPath("/refund")).toBe(true);
    expect(readFileSync("components/site/SiteFooter.tsx", "utf8")).toContain('href="/refund"');
  });

  it("states final sales but keeps the rights that cannot be waived (both languages)", () => {
    const enText = text(REFUND_DOCUMENT);
    const trText = text(REFUND_DOCUMENT_TR);
    expect(REFUND_DOCUMENT.sections.map((s) => s.id)).toEqual(REFUND_DOCUMENT_TR.sections.map((s) => s.id));
    expect(enText).toMatch(/non-refundable/);
    expect(enText).toMatch(/Article 15\(1\)\(ğ\)/);
    expect(enText).toMatch(/proportionate/);
    expect(enText).toMatch(/Nothing in this policy excludes or limits rights/);
    expect(enText).toMatch(/Creem Buyer Terms/);
    expect(enText).not.toMatch(/Paddle/);
    expect(trText).toMatch(/15\/1-ğ/);
    expect(trText).toMatch(/orantılı/);
    expect(trText).toMatch(/emredici tüketici mevzuatından doğan haklarınızı/);
  });

  it("checkout requires the immediate-performance acknowledgement and records it server-side", () => {
    const page = readFileSync("components/checkout/CheckoutPage.tsx", "utf8");
    expect(page).toMatch(/if \(!consent\) \{[\s\S]{0,200}setError\(t\("checkout\.consent_needed"\)\)/);
    const parts = readFileSync("components/checkout/parts.tsx", "utf8");
    expect(parts).toMatch(/t\("pricing\.withdrawal_consent"\)\}\{" "\}\s*<Link href=\{REFUND_PATH\}/);
    for (const checkout of ["CheckoutPage", "SingleOrder"]) {
      expect(readFileSync(`components/checkout/${checkout}.tsx`, "utf8")).toMatch(/<Consent\b/);
    }
    const route = readFileSync("app/api/billing/checkout/route.ts", "utf8");
    expect(route).toContain("withdrawalConsent: z.literal(true)");
    expect(route).toContain("withdrawal_waiver_at: new Date().toISOString()");
    for (const dict of [{ ...appEn, ...siteEn }, { ...appTr, ...siteTr }] as Record<string, string>[]) {
      expect(dict["pricing.withdrawal_consent"]).toBeTruthy();
      expect(dict["checkout.consent_needed"]).toBeTruthy();
      expect(dict["legal.refund"]).toBeTruthy();
    }
  });
});
