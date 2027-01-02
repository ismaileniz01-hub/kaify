/**
 * K-076: most dictionaries are still largely English, yet a matching browser
 * language selected them automatically. Only the reviewed languages open by
 * themselves; the others are a choice in the picker. Placeholders must survive.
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
  it("opens in the first device language that has been reviewed", () => {
    expect(detectLangFromNavigator(["pl-PL"])).toBe("pl");
    expect(detectLangFromNavigator(["xx-XX", "ga-IE", "de-DE"])).toBe("de");
    expect(detectLangFromNavigator(["tr-TR"])).toBe("tr");
    expect(detectLangFromNavigator(["ga-IE"])).toBe("en");
    for (const code of REVIEWED_LANG_CODES) expect(detectLangFromNavigator([code])).toBe(code);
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
