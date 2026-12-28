import { LANG_OPTIONS, type LangCode } from "@/lib/lang-context";

const FLAG_FONT = { fontFamily: '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", system-ui, sans-serif' };

/**
 * The chosen language as a closed language box shows it; the real select lies
 * unseen on top. The flag stands in the system's emoji font, because in ours
 * it fetches a 36 KB file of symbols for one small picture.
 */
export function CurrentLanguage({ lang, className }: { lang: LangCode; className: string }) {
  const label = LANG_OPTIONS.find((option) => option.code === lang)?.label ?? "";
  const cut = label.indexOf(" ");
  return (
    <span aria-hidden className={className}>
      <span style={FLAG_FONT}>{label.slice(0, cut)}</span>
      {label.slice(cut)}
    </span>
  );
}
