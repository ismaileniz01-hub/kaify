"use client";

/**
 * The words of the public site. Every component that shows them takes useLang
 * from here, which also brings the texts along; the app never loads them.
 */
import en from "@/lib/lang/site/en.json";
import { registerTexts } from "@/lib/i18n/text-sources";

registerTexts("site", en, (code) =>
  import(`@/lib/lang/site/${code}.json`).then((mod: { default: Record<string, string> }) => mod.default),
);

export { useLang } from "@/lib/lang-context";
