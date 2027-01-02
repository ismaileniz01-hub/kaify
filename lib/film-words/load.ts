import { fillLine, listOf } from "./lines";
import type { FilmScript, FilmText, LineRef } from "./types";
import { formTextLang, loadFormText } from "@/lib/form-coach/load-text";
import type { MuscleId } from "@/lib/form-coach/types";
import { localeFor } from "@/lib/i18n/format";
import { isRtlLang } from "@/lib/i18n/text-direction";
import type { LangCode } from "@/lib/lang-context-types";

/** The words of one film in the language of the reader. `name` is that of the exercise. */
export async function loadFilmWords(id: string, lang: LangCode, name: string): Promise<{ script: FilmScript; text: FilmText }> {
  const found = formTextLang(lang);
  const [script, lines, { text: form }] = await Promise.all([
    import(`./films/${id}.json`).then((module) => module.default as FilmScript),
    import(`./text/${found}.json`).then((module) => module.default as string[]),
    loadFormText(lang),
  ]);
  // A number such as 45–60° keeps its own direction inside a line written from right to left.
  const line = (ref: LineRef) => fillLine(lines, typeof ref === "number" || !isRtlLang(found) ? ref : [ref[0], `\u2066${ref[1]}\u2069`]);
  const nameOf = (ref: LineRef | MuscleId) => (typeof ref === "string" ? form.muscle[ref] : line(ref));
  const upper = (text: string) => text.toLocaleUpperCase(localeFor(found));
  const [cue, ...rest] = [script.t[5], ...script.t.slice(0, 5)] as [LineRef, ...LineRef[][]];
  const tags = [
    name,
    form.ui.breathing,
    script.tag === "setup" ? form.ui.setup : lines[{ grip: 4, hands: 5, feet: 6 }[script.tag]]!,
    lines[0]!,
    lines[1]!,
    form.ui.main_muscles,
  ];
  const rows = [...rest.map(([big, small]) => [line(big!), line(small!)]), [line(cue), listOf(script.mus.map((muscle) => form.muscle[muscle]), found)]];
  return {
    script,
    text: {
      isRtl: isRtlLang(found),
      captions: rows.map(([big, small], index) => ({ tag: upper(tags[index]!), big: big!, small: small! })),
      wrong: upper(lines[2]!),
      right: upper(lines[3]!),
      badge: script.badge.map((ref) => (typeof ref === "string" ? ref : line(ref))) as [string, string],
      strain: nameOf(script.x),
      pins: script.pins.list.map((pin) => nameOf(pin.name)),
    },
  };
}
