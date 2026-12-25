/**
 * K-131: a rate-limited page load showed raw JSON.
 * K-132: social-complete was a dead end in hard-coded English; the MFA page
 *        signed every device out.
 * K-134: unknown addresses answered 307 → /login instead of 404; no favicon.ico.
 * K-135: the Keyboard plugin threw on the web; /signup sent an event the API
 *        refused with 403.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import en from "@/lib/lang/en.json";
import tr from "@/lib/lang/tr.json";
import { isProtectedProductPath, PRODUCT_PATH_PREFIXES } from "@/lib/seo/policy";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "node_modules" ? [] : sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe("unknown addresses are real 404s (K-134)", () => {
  it("only product routes redirect guests to /login", () => {
    expect(isProtectedProductPath("/this-does-not-exist")).toBe(false);
    expect(isProtectedProductPath("/wp-login.php")).toBe(false);
    expect(isProtectedProductPath("/chat")).toBe(true);
    expect(isProtectedProductPath("/chat/maya")).toBe(true);
    expect(isProtectedProductPath("/settings/security")).toBe(true);
    expect(isProtectedProductPath("/chatter")).toBe(false);
  });

  it("the prefix list matches the routes in app/(app)", () => {
    const routes = readdirSync(join(process.cwd(), "app/(app)"))
      .filter((name) => statSync(join(process.cwd(), "app/(app)", name)).isDirectory())
      .filter((name) => !["admin", "login", "signup"].includes(name))
      .map((name) => `/${name}`)
      .sort();
    expect([...PRODUCT_PATH_PREFIXES].sort()).toEqual(routes);
  });

  it("every private route the browser suites visit still redirects guests", () => {
    for (const spec of ["e2e/seo.spec.ts", "e2e/a11y-authenticated.spec.ts"]) {
      const src = read(spec);
      const start = src.search(/const (PRIVATE|AUTH_ROUTES) = \[/);
      const list = src.slice(start, src.indexOf("] as const;", start));
      const routes = [...list.matchAll(/"(\/[^"]+)"/g)].map((m) => m[1]);
      expect(routes.length).toBeGreaterThan(0);
      for (const route of routes) expect(isProtectedProductPath(route), `${spec}: ${route}`).toBe(true);
    }
  });

  it("/favicon.ico is served", () => {
    expect(read("next.config.mjs")).toMatch(/source: "\/favicon\.ico", destination: "\/favicon-32\.png"/);
  });
});

describe("rate-limited pages are readable (K-131)", () => {
  it("answers page loads with an HTML 429 and keeps JSON for the API", () => {
    const middleware = read("middleware.ts");
    expect(middleware).toMatch(/if \(pathname\.startsWith\("\/api\/"\)\) return false;/);
    expect(middleware).toMatch(/if \(wantsHtml\(request, pathname\)\) \{\s+return new NextResponse\(rateLimitedHtml\([^{]+\{\s+status: 429,/);
    expect(middleware).toMatch(/"Content-Type": "text\/html; charset=utf-8"/);
  });
});

describe("social sign-in return page and sign-out scope (K-132)", () => {
  it("is translated and offers a way back", () => {
    const page = read("app/auth/social-complete/page.tsx");
    expect(page).toMatch(/t\(`auth\.social\.\$\{status\}`\)/);
    expect(page).toMatch(/href="\/signup"/);
    expect(page).not.toMatch(/"Signing you in…"|"We could not read/);
    for (const dict of [en, tr] as Record<string, string>[]) {
      for (const key of ["signing_in", "unavailable", "close_window", "no_email", "back_to_signup"]) {
        expect(dict[`auth.social.${key}`]).toBeTruthy();
      }
    }
  });

  it("no client code signs out every device by default", () => {
    const offenders = ["app", "components", "lib"]
      .flatMap((dir) => sourceFiles(join(process.cwd(), dir)))
      .filter((file) => /auth\.signOut\(\)/.test(readFileSync(file, "utf8")));
    expect(offenders).toEqual([]);
  });
});

describe("web sign-in pages have no uncaught errors (K-135)", () => {
  it("loads the Keyboard plugin only on a native platform", () => {
    expect(read("lib/native/keyboard-inset.ts")).toMatch(
      /if \(!Capacitor\.isNativePlatform\(\) \|\| !Capacitor\.isPluginAvailable\("Keyboard"\)\) \{\s+return null;/,
    );
  });

  it("every event the signup wizard posts is client-allowlisted", () => {
    const wizard = read("components/auth/SignupWizard.tsx");
    const route = read("app/api/events/route.ts");
    const allow = route.slice(route.indexOf("const CLIENT_EVENTS"), route.indexOf("]);"));
    const posted = [...wizard.matchAll(/postClientProductEvent\(\{\s+name: "([^"]+)"/g)].map((m) => m[1]);
    expect(posted.length).toBeGreaterThan(0);
    for (const name of new Set(posted)) expect(allow).toContain(`"${name}"`);
  });
});
