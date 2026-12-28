"use client";

import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { SettingsGroup } from "@/components/settings/SettingsKit";
import { useLang } from "@/lib/lang-context";
import { hapticSelection } from "@/lib/native/haptics";

/** The questions people ask most, and the page that solves each one. */
const ANSWERS: { id: string; href?: string }[] = [
  { id: "cancel", href: "/membership" },
  { id: "limits", href: "/membership" },
  { id: "streak", href: "/streak" },
  { id: "calories" },
  { id: "notifications", href: "/settings/notifications" },
  { id: "data", href: "/settings/security" },
  { id: "coaches" },
];

export function HelpAnswers({ index }: { index: number }) {
  const { t } = useLang();
  const [open, setOpen] = useState<string | null>(null);

  return (
    <SettingsGroup title={t("support.faq.title")} index={index} tone="leo">
      {ANSWERS.map(({ id, href }) => {
        const isOpen = open === id;
        return (
          <div key={id} className="hc-answer" data-open={isOpen}>
            <h3>
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={`help-${id}`}
                onClick={() => {
                  void hapticSelection();
                  setOpen(isOpen ? null : id);
                }}
              >
                <span>{t(`support.faq.${id}.q`)}</span>
                <ChevronDown className="h-4 w-4" strokeWidth={2} aria-hidden />
              </button>
            </h3>
            <div id={`help-${id}`} className="hc-answer__more" inert={!isOpen} aria-hidden={!isOpen}>
              <div>
                <p>{t(`support.faq.${id}.a`)}</p>
                {href ? (
                  <Link href={href} className="hc-answer__link">
                    {t("support.faq.open")}
                  </Link>
                ) : null}
              </div>
            </div>
          </div>
        );
      })}
    </SettingsGroup>
  );
}
