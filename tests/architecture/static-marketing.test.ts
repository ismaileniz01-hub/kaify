import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { config } from "@/middleware";

function src(rel: string): string {
  return readFileSync(join(process.cwd(), rel), "utf8");
}

describe("marketing rendering (PERF-004 + F3-09 CSP)", () => {
  it("root layout metadata does not read cookies or headers", () => {
    const layout = src("app/layout.tsx");
    expect(layout).not.toContain("cookies(");
    expect(layout).not.toContain("headers(");
    expect(layout).toContain("export const metadata");
  });

  it("marketing layout stays static (no per-request headers/cookies/nonce)", () => {
    const layout = src("app/(marketing)/layout.tsx");
    expect(layout).not.toContain("headers(");
    expect(layout).not.toContain("x-nonce");
    expect(layout).not.toContain("cookies(");
  });

  it("the public pages do not force a dynamic render", () => {
    for (const page of ["page", "pricing/page", "help/page", "trust/page", "about/page"]) {
      expect(src(`app/(marketing)/${page}.tsx`), page).not.toMatch(/headers\(|cookies\(|force-dynamic|searchParams/);
    }
    for (const part of ["MarketingJsonLd", "HelpJsonLd"]) {
      expect(src(`components/seo/${part}.tsx`), part).not.toContain("headers(");
    }
  });

  it("middleware sends the nonce-less policy for marketing paths only", () => {
    const mw = src("middleware.ts");
    expect(mw).toContain("isMarketingPath(pathname)");
    expect(mw).toContain("buildContentSecurityPolicy(nonce || null");
  });

  it("the site's pictures and clips skip the middleware, so they never use up a visitor's page limit", () => {
    const runs = (path: string) => new RegExp(`^${config.matcher[0]}$`).test(path);
    expect(runs("/pricing")).toBe(true);
    for (const file of readdirSync(join(process.cwd(), "public/site/moves"))) {
      expect(runs(`/site/moves/${file}`), file).toBe(false);
    }
  });

  it("public legal pages do not call cookies()", () => {
    expect(src("app/(marketing)/privacy/page.tsx")).not.toContain("cookies(");
    expect(src("app/(marketing)/terms/page.tsx")).not.toContain("cookies(");
    expect(src("app/(marketing)/cookies/page.tsx")).not.toContain("cookies(");
  });
});
