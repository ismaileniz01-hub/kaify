"use client";

import { useState } from "react";
import { Check, EyeOff, X } from "lucide-react";
import { Replay } from "@/components/form-coach/Replay";
import { DemoFigure } from "@/components/library/DemoFigure";
import { CALM, UNTIDY } from "@/components/form-coach/paint-body";
import { fill } from "@/lib/form-coach/load-text";
import type { Take } from "@/lib/form-coach/takes";
import type { Verdict } from "@/lib/form-judge/judge";
import { LIBRARY_KEYS } from "@/lib/form-judge/library-keys";
import { linesFor } from "@/lib/form-judge/lines";
import type { FaultId, MoveId } from "@/lib/form-judge/moves";
import { shareRecording } from "@/lib/form-judge/recording";
import { summarize } from "@/lib/form-judge/session";
import type { Reason } from "@/lib/form-judge/reasons";
import { faultWords, reasonWords, type wordsFor } from "@/lib/form-judge/text";
import type { Finished } from "./useJudgeCamera";

type Props = { set: Finished; /** Mistakes that cannot be told from where the phone stood. */ blind: FaultId[]; /** Mistakes that are often missed from there. */ weak: FaultId[]; /** The phone stood exactly in front, a step aside it sees more. */ isAhead: boolean; words: ReturnType<typeof wordsFor>["words"] };

const takeOf = (move: MoveId, rep: Verdict): Take => ({
  issue: null,
  lines: rep.kind === "fault" ? linesFor(move, rep.faults[0], rep.limb) : [],
  frames: rep.frames.map(({ t, points }) => ({ t: t - rep.frames[0].t, points: points.map(({ x, y, v }) => [x, y, v] as const) })),
});

/** The set rep by rep, the one thing to change, and the best rep next to the one to fix. */
export function JudgeResult({ set, blind, weak, isAhead, words }: Props) {
  const [wrong, setWrong] = useState<ReadonlySet<number>>(new Set());
  const [drawn] = useState(() => {
    const summary = summarize(set.reps);
    return { ...summary, bestTake: summary.best && takeOf(set.recording.move, summary.best), worstTake: summary.worst && takeOf(set.recording.move, summary.worst) };
  });
  const { reps, good, unseen, faults, small, bestTake, worstTake } = drawn;
  const { move, refused } = set.recording;
  const share = (
    <>
      <button type="button" className="ink-button w-full" onClick={() => void shareRecording(set.recording, wrong)}>{words.share}</button>
      <p className="ink-meta">{words.shared_note}</p>
    </>
  );
  const causes = [...new Set(refused.map(({ reason }) => reason))]
    .filter((reason): reason is Reason => reason !== null)
    .map((reason) => ({ ...reasonWords(words, move, reason), reason, times: refused.filter((one) => one.reason === reason).length }))
    .sort((a, b) => b.times - a.times);
  const notCounted = causes.length > 0 ? (
    <section>
      <h2 className="ink-label">{words.refused_title}</h2>
      <ul className="fj__refused">
        {causes.map(({ reason, name, cue, times }) => (
          <li key={reason}><b>{name}</b> ({fill(words.times, { n: times })}). {cue}</li>
        ))}
      </ul>
      <p className="ink-meta">{words.refused_note}</p>
    </section>
  ) : null;
  if (reps === 0) {
    return (
      <>
        <p className="fj__advice">{notCounted ? words.none_counted : words.nothing}</p>
        {notCounted}
        {notCounted && share}
      </>
    );
  }
  const [main] = [...faults, ...small];
  const namesOf = (ids: FaultId[]) => ids.map((id) => faultWords(words, move, id).name).join(", ");
  const flip = (i: number) =>
    setWrong((before) => {
      const next = new Set(before);
      if (!next.delete(i)) next.add(i);
      return next;
    });

  return (
    <>
      <p className="fj__score">
        <b>{good}<small>/{reps}</small></b> {words.score}
      </p>
      {main ? (
        <section className="fj__advice">
          <h2 className="ink-label">{faults.length > 0 ? words.one_thing : words.small_thing}</h2>
          <p>{faultWords(words, move, main.id).cue}</p>
          <small>{faultWords(words, move, main.id).why}</small>
        </section>
      ) : good > 0 ? <p className="fj__advice">{words.all_good}</p> : null}
      {main ? <DemoFigure exerciseKey={LIBRARY_KEYS[move]} label={`${words.moves[move]}: ${words.demo}`}>{words.demo}</DemoFigure> : null}
      {bestTake || worstTake ? (
        <div className="fj__pair">
          {worstTake ? <Replay take={worstTake} label={words.worst} note="" color={UNTIDY} /> : null}
          {bestTake ? <Replay take={bestTake} label={words.best} note="" color={CALM} /> : null}
        </div>
      ) : null}
      {notCounted}
      {unseen > 0 ? <p>{fill(words.unseen_count, { n: unseen })}</p> : null}
      {blind.length > 0 ? <p>{fill(words.blind, { list: namesOf(blind) })}</p> : null}
      {weak.length > 0 ? <p>{fill(words.weak, { list: namesOf(weak) })}</p> : null}
      {isAhead ? <p>{words.ahead}</p> : null}
      <section>
        <h2 className="ink-label">{words.check}</h2>
        <p>{words.check_why}</p>
        <ol className="fj__reps">
          {set.reps.map((rep, i) => (
            <li key={rep.t}>
              <button type="button" className="touch-44" data-kind={rep.kind} aria-pressed={wrong.has(i)} onClick={() => flip(i)}>
                {rep.kind === "good" ? <Check size={18} aria-hidden /> : rep.kind === "unseen" ? <EyeOff size={18} aria-hidden /> : <X size={18} aria-hidden />}
                <span>{fill(words.rep, { n: i + 1 })}</span>
                <span>{wrong.has(i) ? words.was_good : rep.kind === "good" ? (rep.small ? fill(words.small_note, { name: faultWords(words, move, rep.small).name }) : words.right) : rep.kind === "unseen" ? words.unseen : faultWords(words, move, rep.faults[0]).name}</span>
              </button>
            </li>
          ))}
        </ol>
        {share}
      </section>
    </>
  );
}
