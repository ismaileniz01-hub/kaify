import type { LineRef } from "./types";

export function fillLine(lines: string[], ref: LineRef): string {
  const [index, value] = typeof ref === "number" ? [ref, ""] : ref;
  return (lines[index] ?? "").replace("{0}", value);
}

/** The comma of the language: 、 in Japanese and Chinese, ، in Arabic, Persian and Urdu. Only German and Luxembourgish keep capitals within a line. */
export function listOf(names: string[], lang: string): string {
  const comma = /^(ja|zh)/.test(lang) ? "、" : /^(ar|fa|ur)/.test(lang) ? "، " : ", ";
  const keepsCapitals = /^(de|lb)/.test(lang);
  return names.map((name, index) => (index && !keepsCapitals ? name.charAt(0).toLocaleLowerCase(lang) + name.slice(1) : name)).join(comma);
}

/** The parts a line may be broken at. Thai, Chinese and Japanese are written without spaces. */
export function partsOf(text: string): { parts: string[]; gap: string } {
  if (/[\u0e00-\u0e7f\u3040-\u30ff\u4e00-\u9fff]/.test(text)) {
    if (typeof Intl.Segmenter !== "function") return { parts: [...text], gap: "" };
    const parts: string[] = [];
    for (const { segment } of new Intl.Segmenter(undefined, { granularity: "word" }).segment(text)) {
      // Marks stay with the word before them.
      if (parts.length && /^[\s\p{P}ー]+$/u.test(segment)) parts[parts.length - 1] += segment;
      else parts.push(segment);
    }
    return { parts, gap: "" };
  }
  return { parts: text.split(" ").filter(Boolean), gap: " " };
}

export type Fitted = { size: number; rows: string[][]; gap: string };

/**
 * One row in the wanted size if possible, a little smaller if that is enough, otherwise two rows of similar length.
 * `measure` gives the width of a text in size 1.
 */
export function fitLine(text: string, wanted: number, width: number, measure: (text: string) => number): Fitted {
  const { parts, gap } = partsOf(text);
  const whole = measure(parts.join(gap));
  const single = Math.min(wanted, width / whole);
  if (single >= wanted * 0.8 || parts.length < 2) return { size: single, rows: [parts], gap };
  let best = parts.length - 1;
  let least = Infinity;
  for (let cut = 1; cut < parts.length; cut++) {
    const widest = Math.max(measure(parts.slice(0, cut).join(gap)), measure(parts.slice(cut).join(gap)));
    if (widest < least) [best, least] = [cut, widest];
  }
  return { size: Math.min(wanted * 0.9, width / least), rows: [parts.slice(0, best), parts.slice(best)], gap };
}
