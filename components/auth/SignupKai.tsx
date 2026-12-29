"use client";

import Image from "next/image";
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { KAI_LEVEL_AVATARS, KAI_LEVEL_THRESHOLDS } from "@/lib/kai-level";
import { useLang } from "@/lib/lang-context";
import { otpSendSchema } from "@/lib/validations/auth-otp.schema";

/** What the person at the form is doing, as far as Kai cares. */
export type KaiMood = "idle" | "typing" | "happy" | "ready" | "ask";

/** How Kai takes the email step; on every other step he just sits there. */
export function moodAtEmail(here: boolean, typed: string, accepted: boolean, needsTerms: boolean): KaiMood {
  const email = typed.trim();
  if (!here) return "idle";
  if (needsTerms) return "ask";
  if (otpSendSchema.safeParse({ email }).success) return accepted ? "ready" : "happy";
  return email ? "typing" : "idle";
}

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
 * Kai a new member gets. As soon as the person does something he is here for it.
 */
export function useKaiGrowth(mood: KaiMood) {
  const [level, setLevel] = useState<Level>(BABY);
  const [touring, setTouring] = useState(true);

  useEffect(() => {
    if (!touring) return;
    if (mood !== "idle" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setTouring(false);
      setLevel(BABY);
      return;
    }
    const at = FORMS.findIndex((form) => form.level === level);
    const timer = window.setTimeout(() => {
      const next = FORMS[at + 1];
      setLevel(next?.level ?? BABY);
      if (!next) setTouring(false);
    }, TOUR_MS[at]);
    return () => window.clearTimeout(timer);
  }, [touring, level, mood]);

  // A picked day stays until the person goes on with the form.
  useEffect(() => {
    if (mood !== "idle") setLevel(BABY);
  }, [mood]);

  const pick = useCallback((next: Level) => {
    setTouring(false);
    setLevel(next);
  }, []);

  return { level, touring, pick };
}

/** Eyelids over the baby's eyes: down for a blink, curved up when he is happy. */
function Eyelids() {
  return (
    <svg className="join-kai-lids" viewBox="0 0 503 512" aria-hidden>
      <g fill="#663986">
        <ellipse cx="261" cy="194" rx="46" ry="47" />
        <path d="M350 187c0-27 10-42 22-42 14 0 22 27 22 45 0 15-6 32-13 38 0-9-2-12-9-13h-18c-3-10-4-20-4-28Z" />
      </g>
      <g className="join-kai-lash join-kai-lash--blink">
        <path d="M217 200q44 30 88 0" />
        <path d="M353 196q20 16 39 0" />
      </g>
      <g className="join-kai-lash join-kai-lash--happy">
        <path d="M221 208q40-40 80 0" />
        <path d="M354 202q19-32 37 0" />
      </g>
    </svg>
  );
}

export function SignupKai({
  mood,
  level,
  onPick,
}: {
  mood: KaiMood;
  level: Level;
  onPick: (level: Level) => void;
}) {
  const { t } = useLang();
  const now = FORMS.find((form) => form.level === level) ?? FORMS[0];
  return (
    <div className="join-kai" data-mood={mood}>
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
      <p className="join-kai-day" aria-hidden>
        {t("signup.kai.day", { day: now.day })}
      </p>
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
