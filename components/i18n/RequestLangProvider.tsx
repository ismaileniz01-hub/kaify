"use client";

import dynamic from "next/dynamic";
import type { ComponentType, ReactNode } from "react";
import { LangProvider } from "@/lib/lang-context";
import type { LangCode } from "@/lib/lang-context-types";

type Provider = ComponentType<{ children: ReactNode }>;

/**
 * A provider that already holds its dictionary. Without the file (offline)
 * the app still opens, in English, and the switch is retried by LangProvider.
 */
async function ready(
  lang: LangCode,
  file: Promise<{ default: Record<string, string> }>,
): Promise<Provider> {
  const dict = await file.then((m) => m.default).catch(() => undefined);
  return function ReadyLangProvider({ children }) {
    return (
      <LangProvider initialLang={lang} initialDict={dict}>
        {children}
      </LangProvider>
    );
  };
}

/** Literal imports: Next.js preloads the one file a page needs. */
const PROVIDERS: Partial<Record<LangCode, Provider>> = {
  tr: dynamic(() => ready("tr", import("@/lib/lang/tr.json"))),
  de: dynamic(() => ready("de", import("@/lib/lang/de.json"))),
  fr: dynamic(() => ready("fr", import("@/lib/lang/fr.json"))),
  es: dynamic(() => ready("es", import("@/lib/lang/es.json"))),
  "es-mx": dynamic(() => ready("es-mx", import("@/lib/lang/es-mx.json"))),
  "es-ar": dynamic(() => ready("es-ar", import("@/lib/lang/es-ar.json"))),
  it: dynamic(() => ready("it", import("@/lib/lang/it.json"))),
  pt: dynamic(() => ready("pt", import("@/lib/lang/pt.json"))),
  nl: dynamic(() => ready("nl", import("@/lib/lang/nl.json"))),
  ru: dynamic(() => ready("ru", import("@/lib/lang/ru.json"))),
  pl: dynamic(() => ready("pl", import("@/lib/lang/pl.json"))),
  ro: dynamic(() => ready("ro", import("@/lib/lang/ro.json"))),
  el: dynamic(() => ready("el", import("@/lib/lang/el.json"))),
  sv: dynamic(() => ready("sv", import("@/lib/lang/sv.json"))),
  cs: dynamic(() => ready("cs", import("@/lib/lang/cs.json"))),
  hu: dynamic(() => ready("hu", import("@/lib/lang/hu.json"))),
  uk: dynamic(() => ready("uk", import("@/lib/lang/uk.json"))),
  da: dynamic(() => ready("da", import("@/lib/lang/da.json"))),
  no: dynamic(() => ready("no", import("@/lib/lang/no.json"))),
  fi: dynamic(() => ready("fi", import("@/lib/lang/fi.json"))),
  lt: dynamic(() => ready("lt", import("@/lib/lang/lt.json"))),
  lv: dynamic(() => ready("lv", import("@/lib/lang/lv.json"))),
  et: dynamic(() => ready("et", import("@/lib/lang/et.json"))),
  sk: dynamic(() => ready("sk", import("@/lib/lang/sk.json"))),
  sl: dynamic(() => ready("sl", import("@/lib/lang/sl.json"))),
  hr: dynamic(() => ready("hr", import("@/lib/lang/hr.json"))),
  bg: dynamic(() => ready("bg", import("@/lib/lang/bg.json"))),
  sr: dynamic(() => ready("sr", import("@/lib/lang/sr.json"))),
  is: dynamic(() => ready("is", import("@/lib/lang/is.json"))),
  mt: dynamic(() => ready("mt", import("@/lib/lang/mt.json"))),
  sq: dynamic(() => ready("sq", import("@/lib/lang/sq.json"))),
  bs: dynamic(() => ready("bs", import("@/lib/lang/bs.json"))),
  mk: dynamic(() => ready("mk", import("@/lib/lang/mk.json"))),
  be: dynamic(() => ready("be", import("@/lib/lang/be.json"))),
  lb: dynamic(() => ready("lb", import("@/lib/lang/lb.json"))),
  kk: dynamic(() => ready("kk", import("@/lib/lang/kk.json"))),
  uz: dynamic(() => ready("uz", import("@/lib/lang/uz.json"))),
  ar: dynamic(() => ready("ar", import("@/lib/lang/ar.json"))),
  he: dynamic(() => ready("he", import("@/lib/lang/he.json"))),
  fa: dynamic(() => ready("fa", import("@/lib/lang/fa.json"))),
  ur: dynamic(() => ready("ur", import("@/lib/lang/ur.json"))),
  az: dynamic(() => ready("az", import("@/lib/lang/az.json"))),
  af: dynamic(() => ready("af", import("@/lib/lang/af.json"))),
  yo: dynamic(() => ready("yo", import("@/lib/lang/yo.json"))),
  hi: dynamic(() => ready("hi", import("@/lib/lang/hi.json"))),
  "zh-CN": dynamic(() => ready("zh-CN", import("@/lib/lang/zh-CN.json"))),
  ja: dynamic(() => ready("ja", import("@/lib/lang/ja.json"))),
  ko: dynamic(() => ready("ko", import("@/lib/lang/ko.json"))),
  vi: dynamic(() => ready("vi", import("@/lib/lang/vi.json"))),
  th: dynamic(() => ready("th", import("@/lib/lang/th.json"))),
  id: dynamic(() => ready("id", import("@/lib/lang/id.json"))),
  ms: dynamic(() => ready("ms", import("@/lib/lang/ms.json"))),
  bn: dynamic(() => ready("bn", import("@/lib/lang/bn.json"))),
};

/**
 * Renders the signed-in app in the member's language on the server and holds
 * hydration until the same dictionary is here. Pages used to arrive in
 * English and change language while React was still attaching to them, which
 * flashed and broke hydration (React error #418).
 */
export function RequestLangProvider({ lang, children }: { lang: LangCode; children: ReactNode }) {
  const Ready = PROVIDERS[lang];
  if (!Ready) return <LangProvider initialLang="en">{children}</LangProvider>;
  return <Ready>{children}</Ready>;
}
