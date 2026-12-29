"use client";

import Image from "next/image";
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { KAI_LEVEL_AVATARS, KAI_LEVEL_THRESHOLDS } from "@/lib/kai-level";
import { useLang } from "@/lib/lang-context";

type Level = keyof typeof KAI_LEVEL_AVATARS;

/** The day each form comes, from the product's own thresholds, and how big it stands. */
const SIZES = [0.7, 0.82, 0.92, 1];
const FORMS = KAI_LEVEL_THRESHOLDS.map((step, i) => ({
  level: step.level as Level,
  day: Math.max(1, step.minStreak),
  size: SIZES[i] ?? 1,
}));
const BABY = FORMS[0].level;

/** How long each form is seen before the next one; after the last he is small again. */
const TOUR_MS = [1700, 1500, 1500, 2300];

/**
 * Kai grows once through his four forms, then he is the baby again: that is the
 * Kai a new member gets. Only where he stands in full, beside the form.
 */
export function useKaiGrowth(play: boolean) {
  const [level, setLevel] = useState<Level>(BABY);
  const [touring, setTouring] = useState(false);

  useEffect(() => {
    const seen = window.matchMedia("(min-width: 1024px) and (prefers-reduced-motion: no-preference)").matches;
    setTouring(play && seen);
    setLevel(BABY);
  }, [play]);

  useEffect(() => {
    if (!touring) return;
    const at = FORMS.findIndex((form) => form.level === level);
    const timer = window.setTimeout(() => {
      const next = FORMS[at + 1];
      setLevel(next?.level ?? BABY);
      if (!next) setTouring(false);
    }, TOUR_MS[at]);
    return () => window.clearTimeout(timer);
  }, [touring, level]);

  const pick = useCallback((next: Level) => {
    setTouring(false);
    setLevel(next);
  }, []);

  return { level, touring, pick };
}

/** Eyelids over the baby's eyes, for a blink. */
function Eyelids() {
  return (
    <svg className="join-kai-lids" viewBox="0 0 503 512" aria-hidden>
      <g fill="#663986">
        <ellipse cx="261" cy="194" rx="46" ry="47" />
        <path d="M350 187c0-27 10-42 22-42 14 0 22 27 22 45 0 15-6 32-13 38 0-9-2-12-9-13h-18c-3-10-4-20-4-28Z" />
      </g>
      <g className="join-kai-lash">
        <path d="M217 200q44 30 88 0" />
        <path d="M353 196q20 16 39 0" />
      </g>
    </svg>
  );
}

export function SignupKai({ level, onPick }: { level: Level; onPick: (level: Level) => void }) {
  const { t } = useLang();
  return (
    <div className="join-kai">
      <div className="join-kai-body">
        <span key={level} className="join-kai-light" />
        {FORMS.map((form) => (
          <div
            key={form.level}
            className="join-kai-form"
            data-state={form.level === level ? "now" : form.level < level ? "past" : "next"}
            style={{ "--size": form.size } as CSSProperties}
          >
            <div className="join-kai-breath">
              <Image
                src={KAI_LEVEL_AVATARS[form.level]}
                alt=""
                width={503}
                height={512}
                sizes="26rem"
                loading="eager"
              />
              {form.level === BABY ? <Eyelids /> : null}
            </div>
          </div>
        ))}
      </div>
      <ol className="join-days">
        {FORMS.map((form) => (
          <li key={form.level} data-lit={form.level <= level}>
            <button type="button" aria-pressed={form.level === level} onClick={() => onPick(form.level)}>
              {t("signup.kai.day", { day: form.day })}
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
