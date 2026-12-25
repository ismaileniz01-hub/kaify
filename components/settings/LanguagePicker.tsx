"use client";

import { useMemo, useState } from "react";
import { Check, Search } from "lucide-react";
import { MotionDialog } from "@/components/ui/MotionDialog";
import { groupLocaleOptions } from "@/lib/i18n/locale-picker";
import { LANG_OPTIONS, useLang, type LangCode } from "@/lib/lang-context";

/**
 * Settings language list. Languages whose text is still partly English are
 * listed apart, so nobody picks one expecting a finished translation.
 */
export function LanguagePicker({ onPick }: { onPick: (code: LangCode) => void }) {
  const { lang, setLang, t } = useLang();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const close = () => {
    setOpen(false);
    setSearch("");
  };

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return groupLocaleOptions(
      q
        ? LANG_OPTIONS.filter((opt) => opt.label.toLowerCase().includes(q) || opt.code.toLowerCase().includes(q))
        : LANG_OPTIONS,
    );
  }, [search]);
  const currentLabel = LANG_OPTIONS.find((o) => o.code === lang)?.label ?? lang;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={`${t("settings.language")}: ${currentLabel}`}
        className="touch-44 st-select flex max-w-[9.5rem] items-center gap-2"
      >
        <span className="truncate">{currentLabel}</span>
        <svg
          className={`h-3.5 w-3.5 text-[var(--fg-3)] transition-transform ${open ? "rotate-180" : ""}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
          aria-hidden
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {/* A dialog, not a box inside the card: the card's own layer hid half the list. */}
      <MotionDialog
        open={open}
        onClose={close}
        labelledBy="lang-picker-title"
        panelClassName="st-picker w-[min(22rem,calc(100vw-2rem))] overflow-hidden"
      >
        <h2 id="lang-picker-title" className="sr-only">
          {t("settings.language")}
        </h2>
        <div className="relative border-b border-[var(--ink-line)] px-3 py-2.5">
          <Search className="absolute start-5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--fg-3)]" aria-hidden />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`${t("settings.lang")}...`}
            aria-label={t("settings.lang")}
            className="st-input w-full py-1.5 ps-7 pe-2"
          />
        </div>
        <div className="max-h-[min(60dvh,28rem)] overflow-y-auto overscroll-contain py-1">
          {groups.length === 0 ? (
            <div className="ink-meta px-4 py-6 text-center">{t("settings.lang_not_found")}</div>
          ) : (
            groups.map(({ full, options }) => (
              <div
                key={full ? "full" : "partial"}
                role="group"
                aria-labelledby={full ? "lang-group-full" : "lang-group-partial"}
              >
                <p id={full ? "lang-group-full" : "lang-group-partial"} className="ink-meta px-4 pb-1 pt-3">
                  {t(full ? "settings.lang_full" : "settings.lang_partial")}
                </p>
                {options.map((opt) => {
                  const isActive = lang === opt.code;
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      lang={opt.code}
                      aria-pressed={isActive}
                      onClick={() => {
                        setLang(opt.code);
                        onPick(opt.code);
                        close();
                      }}
                      className={`flex min-h-11 w-full items-center gap-3 px-4 py-2.5 text-start text-sm transition ${
                        isActive
                          ? "bg-[var(--ink-3)] text-[var(--fg-1)]"
                          : "text-[var(--fg-2)] hover:bg-[var(--ink-2)] hover:text-[var(--fg-1)]"
                      }`}
                    >
                      <span className="flex-1 truncate">{opt.label}</span>
                      {isActive && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" strokeWidth={2.5} aria-hidden />
                      )}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>
      </MotionDialog>
    </div>
  );
}
