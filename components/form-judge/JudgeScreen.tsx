"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Check, EyeOff, RefreshCw, SwitchCamera, Volume2, VolumeX, Wand2 } from "lucide-react";
import { InlineAlert } from "@/components/InlineAlert";
import { useCoachVoice } from "@/components/form-coach/useCoachVoice";
import { fill } from "@/lib/form-coach/load-text";
import { jointsHidden } from "@/lib/form-judge/joints";
import type { Model } from "@/lib/form-judge/judge";
import type { MoveId, ReadyId } from "@/lib/form-judge/moves";
import { faultWords, reasonWords, wordsFor } from "@/lib/form-judge/text";
import { DemoCorner } from "@/components/library/DemoCorner";
import { LIBRARY_KEYS } from "@/lib/form-judge/library-keys";
import { JudgeResult } from "./JudgeResult";
import { JudgeSetup } from "./JudgeSetup";
import { useJudgeCamera, type Finished, type Live } from "./useJudgeCamera";

/** A mistake that stays is said again after this many reps, not every time. */
const SAY_AGAIN = 2;
/** After so many right reps in a row one of the key points is said. */
const TIP_EVERY = 3;
const PLACE_AGAIN_MS = 7_000;
/** A longer line is written smaller, so it fits and the picture stays visible. */
const sizeOf = ({ length }: string) => (length > 36 ? "long" : length > 8 ? "middle" : "short");
/** So many of the last reps are shown as dots. */
const TALLY = 15;

/** The networks are data, so they are fetched as files and never parsed as script. */
const MODELS: Record<ReadyId, URL> = {
  squat: new URL("../../lib/form-judge/models/squat.json", import.meta.url),
  sidelunge: new URL("../../lib/form-judge/models/sidelunge.json", import.meta.url),
  deadlift: new URL("../../lib/form-judge/models/deadlift.json", import.meta.url),
  thrust: new URL("../../lib/form-judge/models/thrust.json", import.meta.url),
  bridge: new URL("../../lib/form-judge/models/bridge.json", import.meta.url),
  legext: new URL("../../lib/form-judge/models/legext.json", import.meta.url),
  pushup: new URL("../../lib/form-judge/models/pushup.json", import.meta.url),
  pullup: new URL("../../lib/form-judge/models/pullup.json", import.meta.url),
  press: new URL("../../lib/form-judge/models/press.json", import.meta.url),
  raise: new URL("../../lib/form-judge/models/raise.json", import.meta.url),
  curl: new URL("../../lib/form-judge/models/curl.json", import.meta.url),
  legraise: new URL("../../lib/form-judge/models/legraise.json", import.meta.url),
  hangraise: new URL("../../lib/form-judge/models/hangraise.json", import.meta.url),
};
const loadModel = async (move: ReadyId): Promise<Model> => {
  const response = await fetch(MODELS[move]);
  if (!response.ok) throw new Error(`form-judge: model ${response.status}`);
  return (await response.json()) as Model;
};
export function JudgeScreen({ lang }: { lang: string }) {
  const { words, lang: spoken } = wordsFor(lang);
  const video = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const { voice, muted, toggle } = useCoachVoice(spoken);
  const [move, setMove] = useState<ReadyId>("squat");
  const [model, setModel] = useState<Model | null>(null);
  const [isMissing, setIsMissing] = useState(false);
  const [set, setSet] = useState<Finished | null>(null);
  const { stage, error, live, facing, start, finish, pick } = useJudgeCamera(video, overlay, bar, setSet);
  const name = words.moves[move];

  useEffect(() => {
    let isCurrent = true;
    setModel(null);
    setIsMissing(false);
    loadModel(move).then(
      (next) => {
        if (isCurrent) setModel(next);
      },
      () => {
        if (isCurrent) setIsMissing(true);
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [move]);

  const message = live && messageOf(live, words, move);

  // One line per rep: the number when it was right, otherwise the one thing to change.
  const said = useRef({ told: 0, fault: "", times: 0 });
  useEffect(() => {
    if (!live?.last || live.told === said.current.told) return;
    const { last } = live;
    said.current.told = live.told;
    if (last.kind === "fault") {
      const [fault] = last.faults;
      const times = said.current.fault === fault ? said.current.times + 1 : 0;
      said.current = { told: live.told, fault, times };
      const { name: what, cue } = faultWords(words, move, fault);
      // The first time also what was wrong, later only what to do.
      if (times % SAY_AGAIN === 0) voice.current?.correction(times === 0 ? `${what}. ${cue}` : cue, false);
      else voice.current?.rep(live.reps);
    } else if (last.kind === "other" && last.reason) {
      const { name: what, cue } = reasonWords(words, move, last.reason);
      const isNew = said.current.fault !== last.reason;
      said.current = { told: live.told, fault: last.reason, times: 0 };
      voice.current?.correction(isNew ? `${words.not_counted}. ${what}. ${cue}` : `${words.not_counted}. ${cue}`, false);
    } else if (last.small) {
      // A coach says a small thing once, then waits a few reps before saying it again.
      const times = said.current.fault === last.small ? said.current.times + 1 : 0;
      said.current = { told: live.told, fault: last.small, times };
      if (times % SAY_AGAIN === 0) voice.current?.correction(`${words.right}. ${faultWords(words, move, last.small).cue}`, false);
      else voice.current?.rep(live.reps);
    } else {
      said.current = { told: live.told, fault: "", times: 0 };
      const tip = live.good % TIP_EVERY === 0 ? tipOf(live, words, move) : undefined;
      if (last.isFixed) voice.current?.correction(words.fixed, false);
      else if (tip) voice.current?.correction(`${live.reps}. ${tip}`, false);
      else voice.current?.rep(live.reps);
    }
  }, [live, voice, words, move]);

  const place = !live ? null : live.phase === "placing" ? live.placement : live.isLost ? "lost" : live.isOff && live.placement !== "good" ? live.placement : live.stance ? null : live.told === 0 ? "begin" : null;
  const stance = live && !place ? live.stance : null;
  const placed = useRef({ line: "", t: -Infinity });
  useEffect(() => {
    if (!place || place === "good") return;
    // A place that lasts only a moment is not worth a word.
    const id = setTimeout(() => {
      const [line, t] = [words[place], performance.now()];
      if (placed.current.line === line && t - placed.current.t < PLACE_AGAIN_MS) return;
      placed.current = { line, t };
      voice.current?.status(line);
    }, place === "begin" && move !== "squat" ? 0 : 900);
    return () => clearTimeout(id);
  }, [place, voice, words, move]);

  useEffect(() => {
    if (stance) voice.current?.status(stance === "right" ? words.stance_right : faultWords(words, move, stance).cue);
  }, [stance, voice, words, move]);

  const begin = (camera = facing) => {
    if (!model) return;
    setSet(null);
    said.current = { told: 0, fault: "", times: 0 };
    voice.current?.unlock();
    void start(model, camera);
  };

  const tap = (event: MouseEvent<HTMLDivElement>) => {
    const picture = video.current;
    if (!picture?.videoWidth || !live) return;
    const box = event.currentTarget.getBoundingClientRect();
    const scale = Math.min(box.width / picture.videoWidth, box.height / picture.videoHeight);
    const across = (event.clientX - box.left - box.width / 2) / (picture.videoWidth * scale);
    const down = (event.clientY - box.top - box.height / 2) / (picture.videoHeight * scale);
    if (Math.abs(across) > 0.5 || Math.abs(down) > 0.5) return;
    pick({ x: 0.5 + (facing === "user" ? -across : across), y: 0.5 + down });
  };

  const isOn = stage !== "idle";
  return (
    <div className="phone-shell fj" data-live={isOn} lang={spoken}>
      <header className="fc__head">
        <h1 className="ink-title min-w-0 flex-1">{isOn ? name : set ? words.result : words.title}</h1>
        {isOn ? (
          <button type="button" className="ink-icon-button touch-44" aria-label={words.switch_camera} disabled={stage !== "live"} onClick={() => begin(facing === "user" ? "environment" : "user")}>
            <SwitchCamera size={18} aria-hidden />
          </button>
        ) : null}
        <button type="button" className="ink-icon-button touch-44" aria-label={muted ? words.sound_off : words.sound_on} onClick={toggle}>
          {muted ? <VolumeX size={18} aria-hidden /> : <Volume2 size={18} aria-hidden />}
        </button>
      </header>

      {/* Stays mounted: the camera needs the element before the picture is shown. */}
      <div className="fc__stage" hidden={!isOn} data-mirrored={facing === "user"} onClick={tap}>
        <video ref={video} className="fc__video" playsInline muted />
        <canvas ref={overlay} className="fc__overlay" aria-hidden />
        {stage === "loading" ? <p className="fc__loading" role="status">{words.loading}</p> : null}
        {live ? (
          <>
            {/* The ring fills with the rep and turns green where the rep is complete. */}
            <div ref={bar} className="fj__dial" aria-label={`${words.reps}: ${live.reps}`} role="img">
              <span key={live.reps} className="fc__pop">{live.reps}</span>
              {live.reps > 0 ? <small>{live.good} <Check aria-hidden /></small> : null}
            </div>
            <DemoCorner exerciseKey={LIBRARY_KEYS[move]} label={`${name}: ${words.demo}`} reps={live.told} />
            {live.kinds.length > 0 ? (
              <ol className="fj__tally" aria-hidden>
                {live.kinds.slice(-TALLY).map((kind, i) => <li key={Math.max(0, live.kinds.length - TALLY) + i} data-kind={kind} />)}
              </ol>
            ) : null}
            <div className="fc__message fj__message" role="status" data-kind={message?.kind}>
              {message ? (
                <div key={`${live.told}${message.line}`} className="fj__line" data-size={sizeOf(message.line)}>
                  {message.kind === "right" || message.kind === "small" ? <Check aria-hidden /> : null}
                  {message.kind === "fix" ? <Wand2 aria-hidden /> : null}
                  {message.kind === "unseen" ? <EyeOff aria-hidden /> : null}
                  <p>
                    {message.what ? <small>{message.what}</small> : null}
                    {message.line}
                  </p>
                </div>
              ) : null}
            </div>
          </>
        ) : null}
      </div>

      {isOn ? null : (
        <main className="fj__body">
          {error || isMissing ? <InlineAlert variant="error" message={words[error ?? "load_failed"]} /> : null}
          {set ? (
            <JudgeResult
              key={set.recording.frames.length}
              set={set}
              blind={set.side && model ? [...(model.blind[set.side] ?? []), ...jointsHidden(move, set.side)] : []}
              weak={(set.side && model?.weak[set.side]) || []}
              isAhead={set.side === "ahead"}
              words={words}
            />
          ) : (
            <JudgeSetup move={move} onPick={setMove} words={words} />
          )}
        </main>
      )}

      <footer className="fc__foot">
        {isOn ? (
          <button type="button" className="ink-button ink-button--primary w-full" disabled={stage === "loading"} onClick={finish}>{words.finish}</button>
        ) : (
          <>
            <button type="button" className="ink-button ink-button--primary w-full" disabled={!model} onClick={() => begin()}>{set ? words.again : words.start}</button>
            {set ? (
              <button type="button" className="ink-button w-full" onClick={() => setSet(null)}>
                <RefreshCw size={16} aria-hidden />
                {words.other_move}
              </button>
            ) : null}
          </>
        )}
      </footer>
    </div>
  );
}

type Message = { kind: "right" | "small" | "fix" | "unseen" | "place"; /** What was wrong. */ what?: string; line: string };

/** After a right rep: one of the key points, the next one each time. */
function tipOf({ good }: Live, words: ReturnType<typeof wordsFor>["words"], move: MoveId): string | undefined {
  const tips = words.tips[move];
  return tips && fill(words.remember, { tip: tips[(good + tips.length - 1) % tips.length] });
}

/** What stands on the screen: first whether the person can be seen, then the verdict of the last movement. */
function messageOf(live: Live, words: ReturnType<typeof wordsFor>["words"], move: MoveId): Message {
  const { last } = live;
  if (live.phase === "placing") return { kind: "place", line: live.placement === "good" ? words.ready : words[live.placement] };
  if (live.isLost) return { kind: "unseen", line: words.lost };
  if (live.isOff && live.placement !== "good") return { kind: "unseen", line: words[live.placement] };
  if (live.stance === "right") return { kind: "right", line: words.stance_right };
  if (live.stance) {
    return { kind: "fix", line: faultWords(words, move, live.stance).cue };
  }
  if (!last) return { kind: "place", line: words.begin };
  if (last.kind === "good" && last.small) return { kind: "small", what: words.right_but, line: faultWords(words, move, last.small).cue };
  if (last.kind === "good") return { kind: "right", what: last.isFixed ? undefined : tipOf(live, words, move), line: last.isFixed ? words.fixed : words.right };
  if (last.kind === "fault") {
    const { name, cue } = faultWords(words, move, last.faults[0]);
    return { kind: "fix", what: name, line: cue };
  }
  if (last.kind === "unseen" || !last.reason) return { kind: "unseen", line: words.unseen };
  const { name, cue } = reasonWords(words, move, last.reason);
  return { kind: "fix", what: `${words.not_counted}: ${name}`, line: cue };
}
