"use client";

/** The words of the help, safety and about pages, on top of those of the site. */
import en from "@/lib/lang/help/en.json";
import { registerTexts } from "@/lib/i18n/text-sources";

registerTexts("help", en, (code) =>
  import(`@/lib/lang/help/${code}.json`).then((mod: { default: Record<string, string> }) => mod.default),
);

export { useLang } from "../texts";
