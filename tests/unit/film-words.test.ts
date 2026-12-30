import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import films from "@/lib/exercise-films.json";
import { fillLine, fitLine, listOf, partsOf } from "@/lib/film-words/lines";
import { loadFilmWords } from "@/lib/film-words/load";
import english from "@/lib/film-words/text/en.json";
import type { FilmScript, LineRef } from "@/lib/film-words/types";
import { formTextLang } from "@/lib/form-coach/load-text";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";

const ids = [...new Set(Object.values(films))];
const read = <T,>(path: string) => JSON.parse(readFileSync(`lib/film-words/${path}.json`, "utf8")) as T;
const isLine = (ref: unknown): ref is LineRef => typeof ref !== "string";

describe("words of the films", () => {
  it("has every line in every language of the app", () => {
    const wanted = new Set(SUPPORTED_LOCALES.map((code) => formTextLang(code)).filter((code) => code !== "tr"));
    const found = readdirSync("lib/film-words/text").map((file) => file.replace(".json", ""));
    expect(new Set(found)).toEqual(wanted);
    for (const lang of found) {
      const lines = read<string[]>(`text/${lang}`);
      expect(lines.length, lang).toBe(english.length);
      lines.forEach((line, index) => {
        expect(line.trim(), `${lang} ${index}`).toBe(line);
        expect(line, `${lang} ${index}`).not.toBe("");
        expect(line.includes("{0}"), `${lang} ${index}`).toBe(english[index]!.includes("{0}"));
      });
    }
  });

  it("has a script for every film, and every line it asks for exists", () => {
    expect(new Set(readdirSync("lib/film-words/films").map((file) => file.replace(".json", "")))).toEqual(new Set(ids));
    for (const id of ids) {
      const script = read<FilmScript>(`films/${id}`);
      const refs = [...script.t.flat(), ...script.badge, script.x, ...script.pins.list.map((pin) => pin.name)].filter(isLine);
      for (const ref of refs) {
        const [index, value] = typeof ref === "number" ? [ref, null] : ref;
        // A number is given exactly where the line has a place for it.
        expect(english[index]?.includes("{0}"), `${id} ${index}`).toBe(value !== null);
      }
      expect(script.strain.at.length, id).toBeGreaterThan(20);
      expect(script.pins.list.length, id).toBeGreaterThan(0);
    }
  });

  it("puts the words of one film together", async () => {
    const { text } = await loadFilmWords("bench", "en", "Bench Press");
    expect(text.captions).toHaveLength(6);
    expect(text.captions[0]!.tag).toBe("BENCH PRESS");
    expect([text.wrong, text.right]).toEqual(["WRONG", "RIGHT"]);
    const arabic = (await loadFilmWords("bench", "ar", "x")).text;
    expect(arabic.isRtl).toBe(true);
    expect(JSON.stringify(arabic)).toContain("\u206645–60°\u2069");
    expect(JSON.stringify(text)).not.toContain("\u2066");
  });
});

describe("setting of the lines", () => {
  const measure = (text: string) => text.length;

  it("keeps a line that fits, makes it a little smaller, or breaks it in two", () => {
    expect(fitLine("one two", 10, 100, measure)).toMatchObject({ size: 10, rows: [["one", "two"]] });
    expect(fitLine("one two", 10, 60, measure)).toMatchObject({ rows: [["one", "two"]] });
    const { size, rows } = fitLine("one two six ten", 10, 80, measure);
    expect(rows).toEqual([["one", "two"], ["six", "ten"]]);
    expect(size).toBeLessThanOrEqual(10);
  });

  it("breaks languages without spaces between words", () => {
    const { parts, gap } = partsOf("胸を床に近づける。");
    expect(gap).toBe("");
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.join("")).toBe("胸を床に近づける。");
  });

  it("fills in the number and joins names with the comma of the language", () => {
    expect(fillLine(["about {0}"], [0, "45°"])).toBe("about 45°");
    expect(listOf(["a", "b"], "ja")).toBe("a、b");
    expect(listOf(["Chest", "Front shoulders"], "en")).toBe("Chest, front shoulders");
    expect(listOf(["Brust", "Schultern"], "de")).toBe("Brust, Schultern");
  });
});
