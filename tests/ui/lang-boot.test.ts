import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import * as React from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { detectLangFromTags } from "@/lib/i18n/detect-lang";
import { formatNumber } from "@/lib/i18n/format";
import { LANG_BOOT_SCRIPT, LANG_WAIT_MS } from "@/lib/i18n/lang-boot";
import { LANG_BOOT_CSP_HASH } from "@/lib/i18n/lang-boot-hash";
import { LANG_WAIT_CLASS } from "@/lib/i18n/lang-wait";
import { SUPPORTED_LOCALES } from "@/lib/i18n/dictionary";
import { LangProvider, useLang } from "@/lib/lang-context";
import { buildContentSecurityPolicy } from "@/lib/security/csp";

/** Runs the script with a small stand-in for the page and reports what it did to <html>. */
function boot(languages: string[], stored: string | null = null) {
  const classes = new Set<string>();
  const html = {
    lang: "en",
    dir: "ltr",
    classList: { add: (name: string) => classes.add(name), remove: (name: string) => classes.delete(name) },
  };
  const env = {
    document: { documentElement: html },
    navigator: { languages, language: languages[0] },
    localStorage: { getItem: (key: string) => (key === "kaify-lang" ? stored : null) },
  };
  new Function(...Object.keys(env), LANG_BOOT_SCRIPT)(...Object.values(env));
  return { classes, result: { lang: html.lang, dir: html.dir, waits: classes.has(LANG_WAIT_CLASS) } };
}

describe("language before the first paint", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("leaves English readers alone", () => {
    expect(boot(["en-US"]).result).toEqual({ lang: "en", dir: "ltr", waits: false });
    expect(boot(["ga-IE"]).result).toEqual({ lang: "en", dir: "ltr", waits: false });
    expect(boot(["tr-TR"], "en").result).toEqual({ lang: "en", dir: "ltr", waits: false });
  });

  it("waits for the texts of other languages, but never longer than the limit", () => {
    const turkish = boot(["tr-TR"]);
    expect(turkish.result).toEqual({ lang: "tr", dir: "ltr", waits: true });
    vi.advanceTimersByTime(LANG_WAIT_MS);
    expect(turkish.classes.has(LANG_WAIT_CLASS)).toBe(false);
    expect(boot(["en-US"], "ar").result).toEqual({ lang: "ar", dir: "rtl", waits: true });
  });

  it("picks the same language as the app itself", () => {
    const tags = [...SUPPORTED_LOCALES, "pt-PT", "nb-NO", "zh-Hans-CN", "iw", "in-ID", "es-419", "xx"];
    for (const tag of tags) expect(boot([tag]).result.lang, tag).toBe(detectLangFromTags([tag]));
  });

  // A phone set to Turkish wrote 2.100 where the prerendered page says 2,100, and
  // React then threw the page away and drew it a second time.
  it("starts from the prerendered language in the browser too, numbers included", () => {
    vi.stubGlobal("React", React);
    const Sample = () => {
      const { lang, t } = useLang();
      return React.createElement("p", null, `${formatNumber(2100, lang)} ${t("nav.home")}`);
    };
    const draw = () => renderToString(React.createElement(LangProvider, null, React.createElement(Sample)));
    const server = draw();
    vi.stubGlobal("window", {});
    vi.stubGlobal("localStorage", { getItem: () => "tr" });
    try {
      expect(draw()).toBe(server);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("is allowed by the policy of the product pages and hidden by the stylesheet", () => {
    const hash = `sha256-${createHash("sha256").update(LANG_BOOT_SCRIPT).digest("base64")}`;
    expect(LANG_BOOT_CSP_HASH).toBe(hash);
    expect(buildContentSecurityPolicy("n")).toContain(`'${hash}'`);
    expect(readFileSync("app/styles/global/base.css", "utf8")).toContain(
      `html.${LANG_WAIT_CLASS} body`,
    );
  });
});
