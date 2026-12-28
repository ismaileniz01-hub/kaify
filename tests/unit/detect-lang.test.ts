import { describe, expect, it } from "vitest";
import { SUPPORTED_LOCALES } from "@/lib/i18n/dictionary";
import {
  detectLangFromTags,
  isPlaceholderCopy,
  otpLocaleForLang,
} from "@/lib/i18n/detect-lang";

describe("detectLangFromTags", () => {
  it("maps exact and regional tags onto reviewed picker locales", () => {
    expect(detectLangFromTags(["tr-TR"])).toBe("tr");
    expect(detectLangFromTags(["de-DE"])).toBe("de");
    expect(detectLangFromTags(["es-MX"])).toBe("es-mx");
    expect(detectLangFromTags(["ar-SA"])).toBe("ar");
  });

  it("knows the tags phones use for Norwegian, Hebrew, Indonesian and Chinese", () => {
    const find = (tag: string) => detectLangFromTags([tag], SUPPORTED_LOCALES);
    expect(find("nb-NO")).toBe("no");
    expect(find("nn")).toBe("no");
    expect(find("iw-IL")).toBe("he");
    expect(find("in-ID")).toBe("id");
    expect(find("zh-Hans-CN")).toBe("zh-CN");
    expect(find("zh-cn")).toBe("zh-CN");
    expect(find("pt-BR")).toBe("pt");
  });

  it("falls back to English for unsupported device languages", () => {
    expect(detectLangFromTags(["ga-IE"])).toBe("en");
    expect(detectLangFromTags(["cy"])).toBe("en");
    expect(detectLangFromTags([])).toBe("en");
  });

  it("prefers the first matching tag in the list", () => {
    expect(detectLangFromTags(["ga", "tr-TR", "en"])).toBe("tr");
  });
});

describe("placeholder copy and OTP locale", () => {
  it("treats UNSUPPORTED_LANG as missing copy", () => {
    expect(isPlaceholderCopy("UNSUPPORTED_LANG")).toBe(true);
    expect(isPlaceholderCopy("")).toBe(true);
    expect(isPlaceholderCopy("  ")).toBe(true);
    expect(isPlaceholderCopy("Check your email")).toBe(false);
  });

  it("sends OTP email in Turkish only for Turkish UI", () => {
    expect(otpLocaleForLang("tr")).toBe("tr");
    expect(otpLocaleForLang("en")).toBe("en");
    expect(otpLocaleForLang("de")).toBe("en");
  });
});
