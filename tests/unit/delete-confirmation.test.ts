import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { DELETE_CONFIRMATION_WORD, isDeleteConfirmed } from "@/lib/delete-confirmation";

const LANG_DIR = path.join(process.cwd(), "lib", "lang");
const KEYS = [
  "settings.delete.confirm_label",
  "delete_account.how.app",
  "delete_account.how.web",
] as const;

const locales = readdirSync(LANG_DIR)
  .filter((file) => file.endsWith(".json"))
  .map((file) => ({
    code: file.replace(/\.json$/, ""),
    dict: JSON.parse(readFileSync(path.join(LANG_DIR, file), "utf8")) as Record<string, string>,
  }))
  .filter(({ dict }) => typeof dict[KEYS[0]] === "string");

describe("account deletion word", () => {
  it("covers every language", () => {
    expect(locales.length).toBeGreaterThanOrEqual(50);
  });

  it.each(locales)("$code asks for the word the button accepts", ({ dict }) => {
    for (const key of KEYS) expect(dict[key], key).toContain(DELETE_CONFIRMATION_WORD);
  });

  it("accepts what a phone keyboard writes, and nothing else", () => {
    for (const typed of ["DELETE", "delete", "Delete", " DELETE "]) {
      expect(isDeleteConfirmed(typed)).toBe(true);
    }
    for (const typed of ["", "DELET", "BORRAR", "SUPPR"]) {
      expect(isDeleteConfirmed(typed)).toBe(false);
    }
  });
});

describe("translations keep names as names", () => {
  // Machine translation turned Leo into a lion and Premium into a prize.
  const reviewed = ["de", "fr", "es", "es-ar", "es-mx", "it"];
  const en = locales.find(({ code }) => code === "en")!.dict;

  it.each(reviewed)("%s", (code) => {
    const { dict } = locales.find((locale) => locale.code === code)!;
    for (const [key, source] of Object.entries(en)) {
      for (const name of ["Alex", "Maya", "Leo", "Creem"]) {
        if (new RegExp(`\\b${name}\\b`).test(source)) expect(dict[key], key).toContain(name);
      }
    }
    for (const plan of ["essential", "pro", "premium"]) {
      const key = `pricing.plan.${plan}.name`;
      expect(dict[key]).toBe(en[key]);
    }
  });
});
