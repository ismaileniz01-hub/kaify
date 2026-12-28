"use client";

import { ChevronDown } from "lucide-react";
import { CurrentLanguage } from "@/components/i18n/CurrentLanguage";
import { LANG_OPTIONS, type LangCode } from "@/lib/lang-context";
import { useLang } from "./texts";

export function LangSelect() {
  const { lang, setLang, t } = useLang();
  return (
    <label className="s-lang">
      <span className="sr-only">{t("landing.nav.language")}</span>
      <CurrentLanguage lang={lang} className="s-lang__now" />
      <ChevronDown size={16} aria-hidden />
      <select value={lang} onChange={(event) => setLang(event.target.value as LangCode)}>
        {LANG_OPTIONS.map((option) => (
          <option key={option.code} value={option.code}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
