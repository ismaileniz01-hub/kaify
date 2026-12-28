/**
 * K-082: legal bodies were English (or Turkish) under <html lang="de"> etc.
 * K-083: /pricing server HTML was a spinner (native gate was `native !== false`).
 * K-084: the legal top nav did not wrap (404px wide on 360px screens).
 * K-085: store buttons pointed at listings that 404; copy promised "free".
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import en from "@/lib/lang/en.json";
import siteEn from "@/lib/lang/site/en.json";
import siteTr from "@/lib/lang/site/tr.json";
import tr from "@/lib/lang/tr.json";
import { readCssWithImports } from "../helpers/css";
import { middleware } from "@/middleware";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("legal pages declare their content language (K-082)", () => {
  it("documents carry lang of the text, not of the UI", () => {
    expect(read("components/legal/LegalDocumentContent.tsx")).toMatch(/<article lang=\{lang\}/);
    for (const f of ["TermsOfServiceContent", "CookiePolicyContent", "RefundPolicyContent"]) {
      expect(read(`components/legal/${f}.tsx`)).toMatch(/lang=\{lang === "tr" \? "tr" : "en"\}/);
    }
    const shell = read("components/legal/LegalPageShell.tsx");
    expect(shell).toMatch(/<main [^>]*lang=\{contentLang\}/);
    expect(shell).toMatch(/<p lang=\{contentLang \?\? "en"\}/);
  });

  it("the Turkish-only KVKK notice is marked tr and points English readers to the policy", () => {
    const kvkk = read("app/(marketing)/kvkk/page.tsx");
    expect(kvkk).toMatch(/contentLang="tr"/);
    expect(kvkk).toMatch(/<p lang="en"[\s\S]*Privacy Policy/);
  });
});

describe("legal nav fits small screens (K-084)", () => {
  it("wraps and is a named landmark", () => {
    const shell = read("components/legal/LegalPageShell.tsx");
    expect(shell).toMatch(/<nav\s+aria-label=\{t\("legal\.nav_label"\)\}\s+className="lg-nav"/);
    expect(readCssWithImports("app/styles/site/legal.css")).toMatch(/\.lg-nav \{[^}]*flex-wrap: wrap;/);
    for (const dict of [en, tr] as Record<string, string>[]) expect(dict["legal.nav_label"]).toBeTruthy();
  });
});

describe("/pricing renders its content on the server (K-083)", () => {
  it("only a confirmed native shell gets the spinner", () => {
    const page = read("components/site/pricing/PricingPage.tsx");
    expect(page).toMatch(/if \(native === true\) \{/);
    expect(page).not.toMatch(/native !== false/);
  });

  it("the store app's WebView is redirected to sign-in before any HTML", async () => {
    const req = (ua: string) =>
      new NextRequest("https://kaifyai.org/pricing", { headers: { "user-agent": ua } });
    const app = await middleware(req("Mozilla/5.0 (iPhone) AppleWebKit KaifyNative"));
    expect(app.status).toBe(307);
    expect(new URL(app.headers.get("location") ?? "").pathname).toBe("/login");
    const browser = await middleware(req("Mozilla/5.0 (Windows NT 10.0) Chrome/130"));
    expect(browser.headers.get("location")).toBeNull();
  });
});

describe("no dead store buttons or 'free' promise (K-085)", () => {
  it("store URLs have no guessed default", () => {
    const links = read("lib/marketing/store-links.ts");
    expect(links).not.toMatch(/apps\.apple\.com\/app\/kaify"/);
    expect(links).toMatch(/NEXT_PUBLIC_APP_STORE_URL\?\.trim\(\) \|\| null/);
    expect(links).toMatch(/NEXT_PUBLIC_PLAY_STORE_URL\?\.trim\(\) \|\| null/);
    expect(read("components/site/StoreLinks.tsx")).toMatch(
      /if \(!APP_STORE_URL && !PLAY_STORE_URL\) return null;/,
    );
  });

  it("no text of the public site promises a free product", () => {
    for (const dict of [siteEn, siteTr] as Record<string, string>[]) {
      const free = Object.entries(dict).filter(([, text]) => /\bfree\b|ücretsiz|bedava/i.test(text));
      expect(free).toEqual([]);
    }
  });
});
