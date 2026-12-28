import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { GET as llmsText } from "@/app/llms.txt/route";
import { PRICING_PLANS } from "@/lib/marketing/pricing-plans";
import { DEFAULT_SEO_DESCRIPTION } from "@/lib/seo/metadata";

describe("marketing JSON-LD (SEO structured data)", () => {
  it("emits Organization, WebSite, and SoftwareApplication without fake ratings", () => {
    const src = readFileSync(
      join(process.cwd(), "components", "seo", "MarketingJsonLd.tsx"),
      "utf8",
    );
    expect(src).toContain('"@type": "Organization"');
    expect(src).toContain('"@type": "WebSite"');
    expect(src).toContain('"@type": "SoftwareApplication"');
    expect(src).toContain('legalName: "Kaify Ai"');
    const prices = PRICING_PLANS.map((plan) => plan.priceMonthly);
    expect(src).toContain(`lowPrice: "${Math.min(...prices)}"`);
    expect(src).toContain(`highPrice: "${Math.max(...prices)}"`);
    expect(src).toContain("featureList");
    expect(src).toContain('priceCurrency: "USD"');
    expect(src).not.toMatch(/aggregateRating|reviewRating|bestRating/);
  });

  it("tells search engines and AI assistants only what the app does", async () => {
    const files = ["components/seo/MarketingJsonLd.tsx", "public/manifest.json"].map((file) =>
      readFileSync(join(process.cwd(), file), "utf8"),
    );
    const llms = await llmsText().text();
    for (const text of [...files, llms, DEFAULT_SEO_DESCRIPTION]) {
      // No live form or posture check, no store apps yet, no people behind the coaches.
      expect(text).not.toMatch(/posture|your form|form analysis|iOS, Android|expert coach/i);
    }
    for (const plan of PRICING_PLANS) expect(llms).toContain(`${plan.name}: $${plan.priceMonthly} a month`);
    expect(llms).toContain("not in the stores yet");
  });
});
