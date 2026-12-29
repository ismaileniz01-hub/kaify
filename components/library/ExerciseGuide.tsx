"use client";

import { useEffect, useState } from "react";
import { isRtlLang } from "@/lib/i18n/text-direction";
import { useLang } from "@/lib/lang-context";
import type { Instruction } from "@/lib/form-coach/instruction";
import type { LoadedText, RuleId } from "@/lib/form-coach/load-text";

const RULES: RuleId[] = ["warm_up", "weight", "range", "pain", "pressure"];

export type LoadedGuide = { instruction: Instruction } & LoadedText;

/** Loads the written guide on demand. `null` while loading, `false` when there is none. */
export function useExerciseGuide(exerciseKey: string): LoadedGuide | null | false {
  const { lang } = useLang();
  const [guide, setGuide] = useState<LoadedGuide | null | false>(null);

  useEffect(() => {
    let active = true;
    Promise.all([import("@/lib/form-coach/instruction"), import("@/lib/form-coach/load-text")])
      .then(async ([{ getInstruction }, { loadFormText }]) => {
        const instruction = getInstruction(exerciseKey);
        const loaded = await loadFormText(lang);
        if (!active) return;
        const known = instruction && loaded.text.exercises[instruction.textKey];
        setGuide(known ? { instruction, ...loaded } : false);
      })
      .catch(() => {
        if (active) setGuide(false);
      });
    return () => {
      active = false;
    };
  }, [exerciseKey, lang]);

  return guide;
}

function Steps({ title, items, lang }: { title: string; items: string[]; lang: string }) {
  return (
    <section>
      <h3 className="ink-heading">{title}</h3>
      <ol className="lb-guide__steps" lang={lang}>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ol>
    </section>
  );
}

export function ExerciseGuide({ guide }: { guide: LoadedGuide }) {
  const { instruction, text, lang, guideLang, isMachineGuide } = guide;
  const { ui } = text;
  const exercise = text.exercises[instruction.textKey];
  const names = (ids: Instruction["muscles"]["main"]) => ids.map((id) => text.muscle[id]).join(", ");
  const facts: Array<[string, string, string?]> = [
    [ui.main_muscles, names(instruction.muscles.main)],
    [ui.helper_muscles, names(instruction.muscles.helpers)],
    [ui.good_rep, exercise.good, guideLang],
    [ui.breathing, text.breath[instruction.breath]],
    [ui.tempo, text.tempo[instruction.tempo]],
  ];

  return (
    // The texts can fall back to English (all of them, or only the written guide), so they carry their own language.
    <div className="lb-guide" lang={lang} dir={isRtlLang(lang) ? "rtl" : "ltr"}>
      <Steps title={ui.setup} items={exercise.setup} lang={guideLang} />
      <Steps title={ui.movement} items={exercise.steps} lang={guideLang} />

      <dl className="lb-guide__facts">
        {facts.map(([term, value, valueLang]) => (
          <div key={term}>
            <dt className="ink-meta">{term}</dt>
            <dd lang={valueLang}>{value}</dd>
          </div>
        ))}
      </dl>

      {exercise.safety ? (
        <section className="lb-guide__safety">
          <h3 className="ink-heading">{ui.safety}</h3>
          <p lang={guideLang}>{exercise.safety}</p>
        </section>
      ) : null}

      <details className="lb-guide__more">
        <summary>{ui.mistakes}</summary>
        <ul className="lb-guide__mistakes">
          {instruction.issues.map((id) => {
            const issue = text.issues[id];
            return (
              <li key={id}>
                <p className="ink-label lb-guide__mistake">{issue.what}</p>
                <p>{issue.why}</p>
                <p className="lb-guide__cue">{issue.cue}</p>
              </li>
            );
          })}
        </ul>
      </details>

      <details className="lb-guide__more">
        <summary>
          {ui.easier} / {ui.harder}
        </summary>
        <dl className="lb-guide__facts">
          <div>
            <dt className="ink-meta">{ui.easier}</dt>
            <dd lang={guideLang}>{exercise.easier}</dd>
          </div>
          <div>
            <dt className="ink-meta">{ui.harder}</dt>
            <dd lang={guideLang}>{exercise.harder}</dd>
          </div>
        </dl>
      </details>

      <details className="lb-guide__more">
        <summary>{ui.rules}</summary>
        <ul className="lb-guide__rules">
          {RULES.map((id) => (
            <li key={id}>{text.rules[id]}</li>
          ))}
        </ul>
      </details>
      {isMachineGuide ? <p className="ink-meta">{ui.auto_translated}</p> : null}
    </div>
  );
}
