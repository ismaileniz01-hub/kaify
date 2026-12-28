"use client";

import { Check, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { MotionDialog } from "@/components/ui/MotionDialog";
import { LANG_OPTIONS, useLang } from "@/lib/lang-context";
import { hapticSelection } from "@/lib/native/haptics";

/** Every language of the app, searchable, in a sheet. */
export function LanguageSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  // setLang also stores the choice in the profile, so coaches and
  // notifications follow it.
  const { lang, setLang, t } = useLang();
  const [query, setQuery] = useState("");

  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return LANG_OPTIONS;
    return LANG_OPTIONS.filter(
      (o) => o.label.toLowerCase().includes(q) || o.code.toLowerCase().includes(q),
    );
  }, [query]);

  const close = () => {
    setQuery("");
    onClose();
  };

  return (
    <MotionDialog
      open={open}
      onClose={close}
      variant="sheet"
      labelledBy="settings-language-title"
      panelClassName="st-sheet w-full max-w-md"
    >
      <div className="st-sheet__head">
        <h2 id="settings-language-title" className="ink-heading">
          {t("settings.lang")}
        </h2>
        <label className="st-search">
          <Search className="h-4 w-4" strokeWidth={2} aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("settings.lang.search")}
            aria-label={t("settings.lang.search")}
          />
        </label>
      </div>
      <div className="st-langs" role="listbox" aria-label={t("settings.lang")}>
        {options.length === 0 ? (
          <p className="ink-meta px-4 py-6 text-center">{t("settings.lang_not_found")}</p>
        ) : (
          options.map((option) => (
            <button
              key={option.code}
              type="button"
              role="option"
              aria-selected={option.code === lang}
              className="st-lang"
              onClick={() => {
                void hapticSelection();
                setLang(option.code);
                close();
              }}
            >
              <span>{option.label}</span>
              {option.code === lang ? <Check className="h-4 w-4" strokeWidth={2.4} aria-hidden /> : null}
            </button>
          ))
        )}
      </div>
    </MotionDialog>
  );
}
