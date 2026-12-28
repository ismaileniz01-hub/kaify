/** Languages written from right to left; the whole page is mirrored for them. */
const RTL_LANGS: ReadonlySet<string> = new Set(["ar", "he", "fa", "ur"]);

export function isRtlLang(code: string): boolean {
  return RTL_LANGS.has(code);
}

/**
 * An English text on a mirrored page. Two invisible marks around each line keep
 * it in its own order. Without them the full stop jumps to the front and
 * "2 meal photos a day" reads "meal photos a day 2". A line of numbers only
 * ("{n} / {total}") follows the page.
 */
export function keepLeftToRight(text: string): string {
  return text.replace(/.+/g, (line) =>
    /[A-Za-z]/.test(line.replace(/\{\w+\}/g, "")) ? `\u2066${line}\u2069` : line,
  );
}
