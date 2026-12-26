"use client";

import Image from "next/image";
import { Eye, Lightbulb, ShieldCheck, Smartphone } from "lucide-react";
import { DemoFigure } from "@/components/library/DemoFigure";
import { demoOf } from "@/lib/exercise-demo";
import { LIBRARY_KEYS } from "@/lib/form-judge/library-keys";
import { faultsOf, GROUPS, type Group, type ReadyId } from "@/lib/form-judge/moves";
import { faultWords, type wordsFor } from "@/lib/form-judge/text";

type Props = { move: ReadyId; onPick: (move: ReadyId) => void; words: ReturnType<typeof wordsFor>["words"] };

/** Before the set: which movement, how it is done right, where the phone goes and what will be noticed. */
export function JudgeSetup({ move, onPick, words }: Props) {
  const group = (Object.keys(GROUPS) as Group[]).find((id) => (GROUPS[id] as readonly ReadyId[]).includes(move))!;
  return (
    <>
      <fieldset className="fj__moves">
        <legend className="sr-only">{words.pick}</legend>
        <div className="fj__groups">
          {(Object.keys(GROUPS) as Group[]).map((id) => (
            <button key={id} type="button" className="touch-44" aria-pressed={group === id} onClick={() => onPick(GROUPS[id][0])}>{words.groups[id]}</button>
          ))}
        </div>
        {/* A group of one leaves nothing to choose. */}
        {GROUPS[group].length > 1 ? (
          <div className="fj__cards">
            {GROUPS[group].map((id) => (
              <label key={id}>
                <input type="radio" name="move" checked={move === id} onChange={() => onPick(id)} />
                <Image src={demoOf(LIBRARY_KEYS[id])!.poster} alt="" width={96} height={96} unoptimized />
                <span>{words.moves[id]}</span>
              </label>
            ))}
          </div>
        ) : null}
      </fieldset>

      <DemoFigure exerciseKey={LIBRARY_KEYS[move]} label={`${words.moves[move]}: ${words.demo}`}>
        <b>{words.moves[move]}</b>
        {words.demo}
      </DemoFigure>

      {words.tips[move] ? (
        <section className="fj__info">
          <Lightbulb aria-hidden />
          <div>
            <h2>{words.tips_title}</h2>
            <ul className="fj__knows">
              {words.tips[move].map((tip) => <li key={tip}>{tip}</li>)}
            </ul>
          </div>
        </section>
      ) : null}
      <section className="fj__info">
        <Smartphone aria-hidden />
        <div>
          <h2>{words.place_title}</h2>
          <p>{words.place[move]}</p>
          <p>{words.intro[0]}</p>
        </div>
      </section>
      <section className="fj__info">
        <Eye aria-hidden />
        <div>
          <h2>{words.knows}</h2>
          <p>{words.intro[1]}</p>
          <ul className="fj__knows">
            {faultsOf(move).map((id) => <li key={id}>{faultWords(words, move, id).name}</li>)}
          </ul>
        </div>
      </section>
      <p className="fj__private">
        <ShieldCheck aria-hidden />
        {words.private}
      </p>
    </>
  );
}
