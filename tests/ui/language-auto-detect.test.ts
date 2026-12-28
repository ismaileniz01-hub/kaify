/**
 * K-076: dictionaries used to be 70-76% English, so the device language could
 * not pick them. Since 2026-12-28 every shipped language is translated in full
 * and the app opens in the language of the device; placeholders must survive.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { detectLangFromNavigator } from "@/lib/i18n/detect-lang";
import { REVIEWED_LANG_CODES } from "@/lib/i18n/reviewed-locales";

const LANG_DIR = join(process.cwd(), "lib", "lang");
const read = (code: string) =>
  JSON.parse(readFileSync(join(LANG_DIR, `${code}.json`), "utf8")) as Record<string, string>;

describe("automatic language selection (K-076)", () => {
  it("opens in the first device language that Kaify ships", () => {
    expect(detectLangFromNavigator(["pl-PL"])).toBe("pl");
    expect(detectLangFromNavigator(["xx-XX", "he-IL", "de-DE"])).toBe("he");
    expect(detectLangFromNavigator(["tr-TR"])).toBe("tr");
    expect(detectLangFromNavigator(["ga-IE"])).toBe("en");
    for (const code of REVIEWED_LANG_CODES) expect(detectLangFromNavigator([code])).toBe(code);
    expect(REVIEWED_LANG_CODES).toHaveLength(readdirSync(LANG_DIR).filter((f) => f.endsWith(".json")).length);
  });
});

describe("placeholders survive translation in every locale (K-076)", () => {
  const en = read("en");
  const withPlaceholders = Object.entries(en).filter(([, v]) => /\{[a-zA-Z_]+\}/.test(v));
  const locales = readdirSync(LANG_DIR)
    .filter((f) => f.endsWith(".json") && f !== "en.json")
    .map((f) => f.replace(/\.json$/, ""));

  it.each(locales)("%s keeps every {placeholder}", (code) => {
    const dict = read(code);
    const broken: string[] = [];
    for (const [key, value] of withPlaceholders) {
      const local = dict[key];
      if (local === undefined || local === "UNSUPPORTED_LANG") continue; // falls back to English
      const want = (value.match(/\{[a-zA-Z_]+\}/g) ?? []).sort().join();
      const got = (local.match(/\{[a-zA-Z_]+\}/g) ?? []).sort().join();
      if (want !== got) broken.push(key);
    }
    expect(broken).toEqual([]);
  });
});
