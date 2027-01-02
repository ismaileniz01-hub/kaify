import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { TERMS_DOCUMENT_TR } from "@/lib/legal/documents/terms-tr";
import { COOKIES_DOCUMENT_TR } from "@/lib/legal/documents/cookies-tr";
import { aiCopy } from "@/lib/ai/ai-copy";
import { highRiskSafetyResponse } from "@/lib/ai/high-risk-safety";
import serverTexts from "@/lib/i18n/copy/server.json";
import { SUPPORTED_LOCALES } from "@/lib/i18n/dictionary";
import { LOCALE_PICKER_OPTIONS } from "@/lib/i18n/locale-picker";
import {
  LOCALE_MIN_TRANSLATED_RATIO,
  REVIEWED_LANG_CODES,
} from "@/lib/i18n/reviewed-locales";

const LANG_DIR = join(process.cwd(), "lib", "lang");

function readRaw(code: "en" | "tr"): string {
  return readFileSync(join(LANG_DIR, `${code}.json`), "utf8");
}

function readLocale(code: string): Record<string, string> {
  return JSON.parse(readFileSync(join(LANG_DIR, `${code}.json`), "utf8"));
}

function placeholders(value: string): string[] {
  return [...value.matchAll(/\{([a-zA-Z0-9_]+)\}/g)]
    .map((match) => match[1])
    .toSorted();
}

const NAMES =
  /\b(Kaify AI|Kaify AI|Kaify|Kai|Alex|Maya|Leo|Thunder|Freezies?|Creem|Anthropic|Gemini|Supabase|Railway|Google|Apple|Android|iOS|Premium|Essential|Pro)\b/g;

/** Exercise names, gym words and brand names are English in every language. */
function staysEnglish(key: string, value: string): boolean {
  if (key.startsWith("library.ex.")) return true;
  if (["workout.day.push", "workout.day.pull", "workout.deload"].includes(key)) return true;
  if (/^(KVKK|VIP|FAQ|kg|\{sets\}x\{reps\})$/.test(value)) return true;
  const rest = value.replace(/\{[^}]*\}|https?:\/\/\S+|\S+@\S+/g, "").replace(NAMES, "");
  return !/[A-Za-z]{2}/.test(rest);
}

function untranslatedKeys(en: Record<string, string>, locale: Record<string, string>): string[] {
  return Object.keys(en).filter(
    (key) => !staysEnglish(key, en[key]!) && (!locale[key]?.trim() || locale[key] === en[key]),
  );
}

describe("EN/TR localization quality", () => {
  const en = readLocale("en");
  const tr = readLocale("tr");

  it.each(["en", "tr"] as const)("%s has no duplicate JSON keys", (code) => {
    const keys = [...readRaw(code).matchAll(/^\s*"([^"]+)"\s*:/gm)].map(
      (match) => match[1],
    );
    const duplicates = keys.filter((key, index) => keys.indexOf(key) !== index);
    expect([...new Set(duplicates)]).toEqual([]);
  });

  it("preserves placeholders between English and Turkish", () => {
    const mismatches = Object.keys(en).filter(
      (key) =>
        JSON.stringify(placeholders(en[key])) !==
        JSON.stringify(placeholders(tr[key] ?? "")),
    );
    expect(mismatches).toEqual([]);
  });

  it("keeps check-in terminology distinct from authentication", () => {
    const checkInKeys = Object.keys(tr).filter(
      (key) => key.includes("check_in") || key.includes("checkin"),
    );
    const collisions = checkInKeys.filter((key) =>
      /\bgiriş(?: yap| yapıldı| yaptın| yapılamadı)?\b/i.test(tr[key]),
    );
    expect(collisions).toEqual([]);
  });

  it("uses the canonical Market label in Turkish navigation", () => {
    expect(tr["nav.market"]).toBe("Market");
    expect(tr["market.title"]).toBe("Market");
  });

  it("keeps banned Turkish terminology pairs out of product copy", () => {
    const navShopKeys = ["nav.market", "market.title"];
    for (const key of navShopKeys) {
      expect(tr[key]).not.toMatch(/\bpazar\b/i);
    }
    expect(tr["a11y.loading_page"]).toBe("Sayfa yükleniyor");
    expect(en["admin.costs.title"]).toContain("Cost");
    expect(tr["admin.costs.title"]).toContain("Maliyet");
    expect(tr["common.retry"]).toBe("Tekrar dene");
    expect(tr["offline.retry"]).toMatch(/dene/i);
    expect(tr["signup.wizard.continue"]).toMatch(/^Devam/);
    expect(tr["login.otp.a11y_group"]).toContain("giriş");
  });

  it("ships admin costs/audit/self-heal keys in both locales", () => {
    const prefixes = ["admin.costs.", "admin.audit.", "admin.self_heal."];
    const keys = Object.keys(en).filter((key) =>
      prefixes.some((prefix) => key.startsWith(prefix)),
    );
    expect(keys.length).toBeGreaterThan(20);
    for (const key of keys) {
      expect(tr[key]).toBeTruthy();
    }
  });

  it("has real Turkish copy on the public pages", () => {
    const keys = Object.keys(en).filter((key) => /^(landing|pricing|checkout)\./.test(key));
    expect(keys.length).toBeGreaterThan(150);
    const shared = new Set(["landing.leaderboard.country.turkey"]);
    expect(keys.filter((key) => !tr[key]?.trim())).toEqual([]);
    const same = untranslatedKeys(en, tr).filter((key) => keys.includes(key) && !shared.has(key));
    expect(same.length / keys.length).toBeLessThan(0.1);
  });

  it("offers every dictionary in the picker", () => {
    const source = readFileSync(join(process.cwd(), "lib", "lang-context.tsx"), "utf8");
    expect(source).toContain("LOCALE_PICKER_OPTIONS");
    expect(LOCALE_PICKER_OPTIONS.map((option) => option.code)).toEqual([...SUPPORTED_LOCALES]);
    expect(readdirSync(LANG_DIR).filter((f) => f.endsWith(".json")).sort()).toEqual(
      SUPPORTED_LOCALES.map((code) => `${code}.json`).sort(),
    );
    expect(LOCALE_PICKER_OPTIONS.length).toBeGreaterThan(50);
    for (const option of LOCALE_PICKER_OPTIONS) {
      expect(option.label).toMatch(/\p{Regional_Indicator}{2}/u);
    }
  });

  /** Share of translated texts; the admin panel is only read by us. */
  function translatedShare(code: string): number {
    const texts = Object.fromEntries(Object.entries(en).filter(([key]) => !key.startsWith("admin.")));
    return 1 - untranslatedKeys(texts, readLocale(code)).length / Object.keys(texts).length;
  }

  it("Turkish is translated in full, apart from words both languages share", () => {
    expect(translatedShare("tr")).toBeGreaterThan(0.98);
  });

  it.each(SUPPORTED_LOCALES.filter((code) => code !== "en"))("%s is translated and opens by itself", (code) => {
    expect(translatedShare(code)).toBeGreaterThanOrEqual(LOCALE_MIN_TRANSLATED_RATIO);
    expect(REVIEWED_LANG_CODES as readonly string[]).toContain(code);
  });

  it("the server writes its own chat sentences in every language", () => {
    const keys = Object.keys(serverTexts.nl);
    expect(keys.length).toBeGreaterThan(45);
    for (const code of SUPPORTED_LOCALES.filter((c) => c !== "en" && c !== "tr")) {
      const texts = (serverTexts as Record<string, Record<string, string>>)[code] ?? {};
      // "maya.total" is left out where the word is the same as in English.
      expect(keys.filter((key) => key !== "maya.total" && !texts[key]?.trim()), code).toEqual([]);
    }
    expect(aiCopy("nl", "invalid_coach")).toBe(serverTexts.nl["ai.invalid_coach"]);
    expect(aiCopy("tr", "team_start_first")).not.toBe(aiCopy("en", "team_start_first"));
    for (const code of SUPPORTED_LOCALES.filter((c) => c !== "en")) {
      expect(highRiskSafetyResponse("self_harm_imminent", code), code).not.toBe(
        highRiskSafetyResponse("self_harm_imminent", "en"),
      );
    }
  });

  it("shows exercises by their English names in every language", () => {
    const names = Object.keys(en).filter((key) => key.startsWith("library.ex."));
    expect(names.length).toBeGreaterThan(100);
    for (const code of SUPPORTED_LOCALES) {
      const dict = readLocale(code);
      expect(names.filter((key) => dict[key] !== en[key]), code).toEqual([]);
    }
  });

  it("asks for the word DELETE wherever an account is deleted", () => {
    const keys = Object.keys(en).filter((key) => /\bDELETE\b/.test(en[key]!));
    expect(keys.length).toBeGreaterThan(1);
    for (const code of SUPPORTED_LOCALES) {
      const dict = readLocale(code);
      expect(keys.filter((key) => !dict[key]?.includes("DELETE")), code).toEqual([]);
    }
  });

  it("ships complete Turkish legal documents", () => {
    expect(TERMS_DOCUMENT_TR.sections).toHaveLength(22);
    expect(COOKIES_DOCUMENT_TR.sections).toHaveLength(6);
    expect(
      TERMS_DOCUMENT_TR.sections.every((section) => section.blocks.length > 0),
    ).toBe(true);
    expect(
      COOKIES_DOCUMENT_TR.sections.every((section) => section.blocks.length > 0),
    ).toBe(true);
  });

  it("branches auth emails by request language", () => {
    for (const file of [
      "confirm-signup-otp.en.html",
      "magic-link-otp.en.html",
    ]) {
      const template = readFileSync(
        join(process.cwd(), "supabase", "email-templates", file),
        "utf8",
      );
      expect(template).toContain('{{ if eq (printf "%v" .Data.language) "tr" }}');
      expect(template).toContain("{{ .Token }}");
      expect(template).toContain("{{ else }}");
      for (const code of SUPPORTED_LOCALES.filter((c) => c !== "en")) {
        expect(template, code).toContain(`eq (printf "%v" .Data.language) "${code}"`);
      }
    }
    // The files must match texts.json (exits with an error when they do not).
    execFileSync(process.execPath, ["scripts/build-auth-email-templates.mjs", "--check"]);
    const runbook = readFileSync(
      join(process.cwd(), "supabase", "email-templates", "RUNBOOK.md"),
      "utf8",
    );
    expect(runbook).toContain("npm run auth:otp-template");
  });
});
