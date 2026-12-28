import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * K-077: health/AI consent, cookie and account-deletion texts were English in
 * every sampled language, so users consented to text they may not read. The
 * long legal sentences below must be translated in every locale (short labels
 * such as "Cookies" can legitimately match English, so they are not listed).
 */
const LANG_DIR = join(process.cwd(), "lib", "lang");
const read = (code: string) =>
  JSON.parse(readFileSync(join(LANG_DIR, `${code}.json`), "utf8")) as Record<string, string>;

const LEGAL_KEYS = [
  "consent.terms.desc",
  "consent.ai.desc",
  "consent.ai.health",
  "consent.ai.processing",
  "consent.ai.footer",
  "consent.photo.desc",
  "consent.photo.checkbox",
  "consent.revoke.desc",
  "consent.revoke.push.desc",
  "notif.push.consent_checkbox",
  "cookies.banner.short",
  "cookies.prefs.essential_desc",
  "cookies.prefs.analytics_desc",
  "cookies.prefs.gpc",
  "settings.delete.title",
  "settings.delete.retention",
  "delete_account.intro",
  "delete_account.deleted.body",
  "delete_account.retained.body",
  "delete_account.timeline.body",
];

/** What a buyer agrees to; these texts live with the public site. */
const CHECKOUT_KEYS = ["pricing.withdrawal_consent", "checkout.terms_consent"];

const en = read("en");
const locales = readdirSync(LANG_DIR)
  .filter((f) => f.endsWith(".json"))
  .map((f) => f.replace(/\.json$/, ""))
  .filter((c) => c !== "en" && c !== "zh");

describe("consent and deletion texts are translated (K-077)", () => {
  it("covers every legal key in English", () => {
    for (const key of LEGAL_KEYS) expect(en[key], key).toBeTruthy();
    for (const key of CHECKOUT_KEYS) expect(read("site/en")[key], key).toBeTruthy();
  });

  it.each(locales)("%s has no English consent or deletion text", (code) => {
    const dict = read(code);
    const english = LEGAL_KEYS.filter((k) => dict[k] === en[k]);
    expect(english).toEqual([]);
    const site = read(`site/${code}`);
    expect(CHECKOUT_KEYS.filter((k) => !site[k] || site[k] === read("site/en")[k])).toEqual([]);
  });

  it.each(locales)("%s keeps placeholders intact", (code) => {
    const dict = read(code);
    for (const key of Object.keys(en).filter((k) => /\{[a-zA-Z]+\}/.test(en[k] ?? ""))) {
      if (!/^(consent|settings\.delete|delete_account|cookies|chat\.delete)/.test(key)) continue;
      const want = (en[key]!.match(/\{[a-zA-Z]+\}/g) ?? []).sort();
      const got = (dict[key]?.match(/\{[a-zA-Z]+\}/g) ?? []).sort();
      expect(got, `${code} ${key}`).toEqual(want);
    }
  });
});
