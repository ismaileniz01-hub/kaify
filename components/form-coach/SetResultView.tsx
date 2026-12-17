"use client";

import { useEffect, useState } from "react";
import type { LoadedGuide } from "@/components/library/ExerciseGuide";
import type { Take } from "@/lib/form-coach/takes";
import type { SetResult } from "@/lib/form-coach/types";
import { clock } from "@/lib/training/workout-run";
import { UNTIDY, WRONG } from "./paint-body";
import { Replay } from "./Replay";

/** Time since the set ended, so the next one does not start too early. */
function useSecondsSince(start: number): number {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 250);
    return () => clearInterval(id);
  }, [start]);
  return seconds;
}

type Props = {
  guide: LoadedGuide;
  result: SetResult;
  /** Reps to look at again. */
  takes: Take[];
  hasRest: boolean;
};

export function SetResultView({ guide, result, takes, hasRest }: Props) {
  const { ui, issues, advice } = guide.text;
  const [endedAt] = useState(() => Date.now());
  const rest = useSecondsSince(endedAt);
  const isReps = guide.instruction.mode === "reps" && result.level !== "timer";
  const enoughData = result.advice !== "not_enough_data";
  // With no check left, only the count is known, so the set is not called good or clean.
  const judged =
    result.level !== "timer" && enoughData && guide.instruction.checks.some(({ id }) => !result.notChecked.includes(id));
  const best = judged ? takes.find(({ issue }) => issue === null) : undefined;
  return (
    <div className="fc-result">
      <dl className="fc-figures">
        {isReps ? (
          <div>
            <dt className="ink-meta">{ui.reps}</dt>
            <dd>{result.reps.counted}</dd>
          </div>
        ) : null}
        {isReps && judged ? (
          <div>
            <dt className="ink-meta">{ui.clean_reps}</dt>
            <dd>{result.reps.clean}</dd>
          </div>
        ) : null}
        {isReps && enoughData && result.angle ? (
          <div>
            <dt className="ink-meta">{ui[`angle_${result.angle.joint}`]}</dt>
            <dd dir="ltr">
              {result.angle.low}°–{result.angle.high}°
            </dd>
          </div>
        ) : null}
        <div>
          <dt className="ink-meta">{ui.time}</dt>
          <dd>{clock(result.seconds)}</dd>
        </div>
        {hasRest ? (
          <div>
            <dt className="ink-meta">{ui.rest}</dt>
            <dd>{clock(rest)}</dd>
          </div>
        ) : null}
      </dl>
      {isReps && judged ? (
        <ol className="fc-marks" aria-hidden>
          {result.marks.map((isClean, i) => (
            <li key={i} data-clean={isClean} />
          ))}
        </ol>
      ) : null}
      {result.level === "timer" || (enoughData && !judged) ? null : <p className="fc-advice">{advice[result.advice]}</p>}
      {result.issues.map(({ id, reps, severity }) => (
        <section key={id} className="fc-issue">
          <h3 className="ink-heading">
            {issues[id].what}
            {isReps ? (
              <span className="ink-meta">
                {ui.reps}: {reps}/{result.reps.counted}
              </span>
            ) : null}
          </h3>
          <Replay take={takes.find(({ issue }) => issue === id)} label={ui.replay_wrong} note={ui.replay_note} color={severity === "stop" ? WRONG : UNTIDY} />
          <p>{issues[id].why}</p>
          <p className="fc-issue__cue">{issues[id].cue}</p>
        </section>
      ))}
      {judged && result.issues.length === 0 ? <p>{ui.no_issues}</p> : null}
      {result.issues.length === 0 ? <Replay take={best} label={ui.replay_best} note={ui.replay_note} color={UNTIDY} /> : null}
      {result.notChecked.length > 0 ? (
        <section>
          <p>{ui.not_checked}</p>
          <ul className="fc-unchecked">
            {result.notChecked.map((id) => (
              <li key={id}>
                <b>{issues[id].what}</b>
                {issues[id].cue}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
