"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { Check, Star, Wrench } from "lucide-react";
import { celebrate } from "@/components/app-ui/celebrate";
import { Figure } from "@/components/app-ui/Figure";
import { Ring } from "@/components/app-ui/Ring";
import { InlineAlert } from "@/components/InlineAlert";
import type { FormText } from "@/lib/form-coach/load-text";
import { localeFor } from "@/lib/i18n/format";
import { useLang, type LangCode } from "@/lib/lang-context";
import { weightIn, weightUnit } from "@/lib/units";
import { clock, doneOf, type RunExercise, type RunSummary, type WorkoutRun } from "@/lib/training/workout-run";

export type SendState = "sending" | "sent" | { error: string };

type Props = {
  run: WorkoutRun;
  summary: RunSummary;
  text: FormText;
  send: SendState;
  nameOf: (exercise: RunExercise) => string;
  lang: LangCode;
  onRetry: () => void;
};

const whole = (n: number) => String(Math.round(n));
/** The ring is drawn before the party starts. */
const PARTY_MS = 900;

/** Arrives in order: the ring, the verdict, the figures, the two notes, then every exercise. */
export function WorkoutResult({ run, summary, text, send, nameOf, lang, onRetry }: Props) {
  const { ui, issues } = text;
  const { unit: units } = useLang();
  const ring = useRef<HTMLDivElement>(null);
  const isComplete = summary.sets >= summary.plannedSets;
  useEffect(() => {
    if (!isComplete) return;
    const id = setTimeout(() => celebrate(ring.current, { count: 44, spread: 210 }), PARTY_MS);
    return () => clearTimeout(id);
  }, [isComplete]);

  const at = (i: number) => ({ "--i": i }) as CSSProperties;
  const inMinutes = new Intl.NumberFormat(localeFor(lang), { style: "unit", unit: "minute", maximumFractionDigits: 0 });
  const clean: [string, string] = ["#2dd4a7", "#3ddc97"];
  const figures: Array<[label: string, value: number, format: (n: number) => string, unit?: string]> = [
    ...(summary.reps > 0 ? [[ui.reps, summary.reps, whole] as [string, number, typeof whole]] : []),
    ...(summary.clean !== null ? [[ui.clean_reps, summary.clean, whole, "%"] as [string, number, typeof whole, string]] : []),
    ...(summary.loadKg > 0 ? [[ui.total_weight, weightIn(summary.loadKg, units), whole, weightUnit(units)] as [string, number, typeof whole, string]] : []),
    [ui.time, summary.minutes, (n) => inMinutes.format(n)],
  ];
  return (
    <div className="wr-result">
      <div ref={ring} className="wr-result__ring ink-enter" style={at(0)}>
        <Ring
          size={196}
          stroke={14}
          gap={6}
          tracks={[
            { value: summary.plannedSets > 0 ? summary.sets / summary.plannedSets : 0, colors: ["#ff5c61", "#ff8a3d"] },
            ...(summary.clean === null ? [] : [{ value: summary.clean / 100, colors: clean }]),
          ]}
        >
          <Figure value={summary.sets} format={whole} size="xl" />
          <span className="ink-meta">
            / {summary.plannedSets} {ui.sets}
          </span>
        </Ring>
      </div>

      <header className="wr-result__head ink-enter" style={at(2)}>
        <h3 className="wr-result__verdict">{ui[`verdict_${summary.verdict}`]}</h3>
        {/* Without the camera nobody saw how clean the reps were. */}
        <p>{summary.clean === null && isComplete ? ui.all_sets : ui[`verdict_${summary.verdict}_why`]}</p>
      </header>

      <dl className="wr-figures ink-enter" style={at(3)}>
        {figures.map(([label, value, format, unit]) => (
          <div key={label}>
            <dt className="ink-meta">{label}</dt>
            <dd>
              <Figure value={value} format={format} unit={unit} size="lg" />
            </dd>
          </div>
        ))}
      </dl>

      {summary.best ? (
        <section className="wr-note ink-enter" data-tone="best" style={at(4)}>
          <Star size={18} aria-hidden />
          <div>
            <p className="ink-meta">{ui.best}</p>
            <p className="wr-note__main">{nameOf(summary.best)}</p>
          </div>
        </section>
      ) : null}
      {summary.fix ? (
        <section className="wr-note ink-enter" data-tone="fix" style={at(5)}>
          <Wrench size={18} aria-hidden />
          <div>
            <p className="ink-meta">
              {ui.improve}: {nameOf(summary.fix.exercise)}
            </p>
            <p className="wr-note__main">{issues[summary.fix.issue].cue}</p>
          </div>
        </section>
      ) : null}

      <ul className="wr-log ink-enter" style={at(6)}>
        {run.exercises
          .filter(({ id }) => doneOf(run, id).length > 0)
          .map((exercise) => (
            <li key={exercise.id}>
              <span className="wr-log__name">{nameOf(exercise)}</span>
              <span className="wr-log__sets">
                {doneOf(run, exercise.id).map((set, i) => (
                  <span key={i} data-clean={set.clean === null ? undefined : set.clean >= set.reps * 0.85}>
                    {set.reps > 0 ? set.reps : clock(set.seconds)}
                  </span>
                ))}
              </span>
            </li>
          ))}
      </ul>

      <div className="wr-send" role="status">
        {typeof send === "object" ? (
          <InlineAlert variant="error" message={send.error} onRetry={onRetry} retryLabel={ui.retry} />
        ) : (
          <p className="ink-meta" data-tone={send}>
            {send === "sent" ? <Check size={14} aria-hidden /> : null}
            {send === "sent" ? ui.sent : ui.sending}
          </p>
        )}
      </div>
    </div>
  );
}
