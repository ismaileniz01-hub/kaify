/**
 * K-067: /pricing loaded Paddle.js (which injects ProfitWell) on page open,
 * before any cookie consent. Paddle.js may now load only from a checkout
 * click or when the user returns with a Paddle transaction in the URL.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { hasPaddleResumeParam } from "@/components/billing/PaddleProvider";

const src = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("K-067: Paddle.js is not loaded before a checkout action", () => {
  it("the provider never imports Paddle.js statically", () => {
    const provider = src("components/billing/PaddleProvider.tsx");
    expect(provider).not.toMatch(/import\s*\{[^}]*initializePaddle[^}]*\}\s*from\s*"@paddle\/paddle-js"/);
    expect(provider).toContain('import("@paddle/paddle-js")');
  });

  it("on mount it loads Paddle.js only for a returning checkout", () => {
    const provider = src("components/billing/PaddleProvider.tsx");
    const effect = provider.slice(provider.indexOf("useEffect(() => {"));
    expect(effect).toMatch(/if \(hasPaddleResumeParam\(window\.location\.search\)\) void ensurePaddle\(\);/);
    expect(hasPaddleResumeParam("?_ptxn=txn_123")).toBe(true);
    expect(hasPaddleResumeParam("?transaction_id=txn_1")).toBe(true);
    expect(hasPaddleResumeParam("")).toBe(false);
    expect(hasPaddleResumeParam("?checkout=pro")).toBe(false);
  });

  it("checkout buttons load it on demand", () => {
    for (const file of ["components/landing/PricingPage.tsx", "components/billing/SupporterPackCard.tsx"]) {
      const code = src(file);
      expect(code).toContain("await ensurePaddle()");
      expect(code).not.toMatch(/const \{[^}]*\bready\b[^}]*\} = usePaddle\(\)/);
    }
  });
});
