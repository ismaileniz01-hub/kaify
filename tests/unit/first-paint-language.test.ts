import { existsSync, readFileSync } from "node:fs";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { acceptLanguageTags } from "@/lib/i18n/accept-language";
import { groupLocaleOptions, LOCALE_PICKER_OPTIONS } from "@/lib/i18n/locale-picker";
import { publicPathOfMarketingLang } from "@/lib/i18n/marketing-lang";
import { MARKETING_LANGS, marketingRewrites } from "@/lib/i18n/marketing-rewrites.mjs";
import { REVIEWED_LANG_CODES } from "@/lib/i18n/reviewed-locales";
import { localizedCountryName } from "@/lib/country-names";
import { rateLimitedHtml } from "@/lib/security/rate-limited-page";

const store: { cookie?: string; accept?: string } = {};
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (store.cookie ? { value: store.cookie } : undefined) }),
  headers: async () => new Headers(store.accept ? { "accept-language": store.accept } : {}),
}));

describe("the server picks the visitor's language", () => {
  it("orders Accept-Language by weight and drops refusals", () => {
    expect(acceptLanguageTags("en;q=0.5, tr-TR, tr;q=0.9, *;q=0.1, de;q=0")).toEqual(["tr-TR", "tr", "en"]);
    expect(acceptLanguageTags(null)).toEqual([]);
  });

  it("prefers the last used language, then the browser's, then English", async () => {
    const { requestLang } = await import("@/lib/i18n/request-lang");
    Object.assign(store, { cookie: "de", accept: "tr" });
    expect(await requestLang()).toBe("de");
    Object.assign(store, { cookie: "<script>", accept: "tr-TR,tr;q=0.9" });
    expect(await requestLang()).toBe("tr");
    Object.assign(store, { cookie: undefined, accept: undefined });
    expect(await requestLang()).toBe("en");
  });

  it("serves the prerendered copy of the two landing pages only", () => {
    // Same matching as Next.js: the first rule whose anchored pattern fits wins.
    const served = (path: string, cookie?: string, accept?: string) =>
      marketingRewrites().find((rule) => {
        if (rule.source !== path) return false;
        if ("missing" in rule && cookie) return false;
        const [{ type, value }] = rule.has;
        const actual = type === "cookie" ? cookie : accept;
        return Boolean(actual) && new RegExp(`^${value}$`).test(actual ?? "");
      })?.destination ?? null;
    expect(served("/", undefined, "tr-TR,tr;q=0.9,en;q=0.8")).toBe("/l/tr");
    expect(served("/", undefined, "es-MX,es;q=0.9")).toBe("/l/es-mx");
    expect(served("/", undefined, "es-419,es;q=0.9")).toBe("/l/es");
    expect(served("/pricing", "ar", "tr")).toBe("/l/ar/pricing");
    expect(served("/pricing", "en", "tr")).toBeNull();
    expect(served("/", undefined, undefined)).toBeNull();
    expect(served("/", undefined, "en-US,en;q=0.9,tr;q=0.8")).toBeNull();
    expect(served("/", "ja", "tr")).toBeNull();
    expect(served("/terms", "tr", "tr")).toBeNull();
    expect([...MARKETING_LANGS].sort()).toEqual(REVIEWED_LANG_CODES.filter((code) => code !== "en").sort());
    for (const page of ["page.tsx", "pricing/page.tsx"]) {
      expect(existsSync(`app/(marketing)/l/[lang]/${page}`)).toBe(true);
    }
  });

  it("sends an opened internal address back to the public one", () => {
    expect(publicPathOfMarketingLang("/l/tr")).toBe("/");
    expect(publicPathOfMarketingLang("/l/es-mx/pricing")).toBe("/pricing");
    expect(publicPathOfMarketingLang("/library")).toBeNull();
    expect(publicPathOfMarketingLang("/login")).toBeNull();
  });

  it("never leaves the site from an internal address", async () => {
    const { middleware } = await import("@/middleware");
    const open = (path: string) => middleware(new NextRequest(`https://kaifyai.org${path}`, { headers: { accept: "text/html" } }));
    const direct = await open("/l/tr/pricing?ref=ABCD");
    expect(direct.status).toBe(308);
    expect(direct.headers.get("location")).toBe("https://kaifyai.org/pricing?ref=ABCD");
    const odd = await open("/l/tr//evil.example");
    expect(new URL(odd.headers.get("location") ?? "https://kaifyai.org").host).toBe("kaifyai.org");
  });
});

describe("the wait page speaks the visitor's language", () => {
  it.each([
    [undefined, "tr-TR,tr", "Tekrar dene", 'lang="tr" dir="ltr"'],
    ["ar", "en", "إعادة المحاولة", 'lang="ar" dir="rtl"'],
    ["es-mx", null, "Reintentar", 'lang="es" dir="ltr"'],
    ['"><script>', null, "Try again", 'lang="en" dir="ltr"'],
  ])("%s / %s", (stored, accept, action, attrs) => {
    const html = rateLimitedHtml(stored, accept);
    expect(html).toContain(action);
    expect(html).toContain(attrs);
    expect(html).not.toContain("<script");
  });
});

describe("languages say how finished they are", () => {
  it("lists complete translations apart and loses none", () => {
    const [full, partial] = groupLocaleOptions(LOCALE_PICKER_OPTIONS);
    expect(full.options.map((o) => o.code)).toEqual(REVIEWED_LANG_CODES);
    expect(partial.full).toBe(false);
    expect(full.options.length + partial.options.length).toBe(LOCALE_PICKER_OPTIONS.length);
    expect(groupLocaleOptions([]).length).toBe(0);
  });

  it("names countries in the reader's language", () => {
    expect(localizedCountryName("DE", "tr")).toBe("Almanya");
    expect(localizedCountryName("DE", "fr")).toBe("Allemagne");
  });
});

describe("cookie choice", () => {
  const banner = readFileSync("components/consent/CookieConsentBanner.tsx", "utf8");

  it("shows Reject and Accept with the same weight", () => {
    const classOf = (key: string) => {
      const before = banner.slice(0, banner.indexOf(`t("${key}")`));
      return /className="([^"]*)"[^"]*$/.exec(before)?.[1];
    };
    const reject = classOf("cookies.banner.reject");
    expect(reject).toBeTruthy();
    expect(classOf("cookies.banner.accept")).toBe(reject);
  });

  it("tells the page its height so nothing sits under it", () => {
    expect(banner).toContain("--cookie-banner-h");
    expect(readFileSync("app/styles/global/shell.css", "utf8")).toContain("var(--cookie-banner-h");
  });
});
