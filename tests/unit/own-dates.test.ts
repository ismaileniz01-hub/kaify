import { afterEach, describe, expect, it, vi } from "vitest";
import be from "@/lib/i18n/countries/be.json";
import is from "@/lib/i18n/countries/is.json";
import mk from "@/lib/i18n/countries/mk.json";
import mt from "@/lib/i18n/countries/mt.json";
import uz from "@/lib/i18n/countries/uz.json";
import yo from "@/lib/i18n/countries/yo.json";
import { COUNTRY_NAMES, getCountryName } from "@/lib/country-names";
import { formatDate, formatNumber, formatTime } from "@/lib/i18n/format";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";
import { registerCountryNames } from "@/lib/i18n/own-countries";
import { ownDate } from "@/lib/i18n/own-dates";

const day = new Date(2026, 11, 30, 13, 5);
const OWN = ["be", "is", "mk", "mt", "yo", "az", "bs", "kk"] as const;

describe("languages Chrome cannot write dates in", () => {
  it("write weekday, day and month in their own words", () => {
    const short = { weekday: "short", day: "numeric", month: "short" } as const;
    expect(OWN.map((lang) => formatDate(day, lang, short))).toEqual([
      "ср, 30 сне",
      "mið., 30. des.",
      "сре., 30 дек.",
      "Erb, 30 ta’ Diċ",
      "Ọjọ́rú, 30 Ọ̀pẹ̀",
      "30 dek, Ç.",
      "sri, 30. dec",
      "30 жел., ср",
    ]);
    expect(formatDate(day, "be", { month: "long", year: "numeric" })).toBe("снежань 2026");
    expect(formatDate(day, "be", { day: "numeric", month: "long" })).toBe("30 снежня");
    expect(formatDate(day, "kk", { day: "numeric", month: "long", year: "numeric" })).toBe("2026 ж. 30 желтоқсан");
    expect(formatDate(day, "is", { weekday: "short", day: "numeric" })).toBe("mið. 30.");
  });

  it("have twelve months and seven weekdays, all different", () => {
    for (const lang of OWN) {
      for (const style of ["long", "short"] as const) {
        const months = Array.from({ length: 12 }, (_, i) => ownDate(new Date(2026, i, 1), lang, { month: style }));
        expect(new Set(months).size, `${lang} ${style}`).toBe(12);
        const days = Array.from({ length: 7 }, (_, i) => ownDate(new Date(2026, 0, 4 + i), lang, { weekday: style }));
        expect(new Set(days).size, `${lang} ${style}`).toBe(7);
      }
      for (let i = 0; i < 7; i++) expect(ownDate(new Date(2026, 0, 4 + i), lang, { weekday: "narrow" })).toBeTruthy();
    }
  });

  it("leaves everything else to the browser", () => {
    expect(ownDate(day, "tr", { weekday: "long" })).toBeNull();
    expect(ownDate(day, "is", { day: "numeric" })).toBeNull();
    expect(ownDate(day, "is", { weekday: "long", timeZone: "UTC" })).toBeNull();
    expect(ownDate(new Date("nope"), "is", { weekday: "long" })).toBeNull();
  });

  it("writes numbers and 24-hour times like the neighbour", () => {
    expect(formatNumber(12_345.6, "is")).toBe("12.345,6");
    expect(formatNumber(12_345.6, "mk")).toBe("12.345,6");
    for (const lang of ["be", "is", "mk", "mt", "yo"] as const) expect(formatTime(day, lang)).toBe("13:05");
  });
});

describe("country names", () => {
  afterEach(() => vi.restoreAllMocks());

  it("are complete for the languages Chrome does not know", () => {
    for (const names of [be, is, mk, mt, uz, yo]) expect(Object.keys(names).sort()).toEqual(Object.keys(COUNTRY_NAMES).sort());
  });

  it("come from the language's own list when it brought one", () => {
    registerCountryNames("is", is);
    vi.spyOn(Intl.DisplayNames, "supportedLocalesOf").mockReturnValue([]);
    expect(getCountryName("DE", "is")).toBe("Þýskaland");
  });

  it("know the two places browsers have no name for, in every language", () => {
    Object.entries({ be, is, mk, mt, uz, yo }).forEach(([lang, names]) => registerCountryNames(lang, names));
    for (const lang of SUPPORTED_LOCALES) {
      if (lang === "en") continue;
      expect(getCountryName("ct", lang), lang).not.toBe(COUNTRY_NAMES.ct);
      expect(getCountryName("eh", lang), lang).not.toBe(COUNTRY_NAMES.eh);
    }
    expect(getCountryName("CT", "tr")).toBe("Kuzey Kıbrıs");
  });
});
