"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Check, EyeOff, RefreshCw, SwitchCamera, Volume2, VolumeX, Wand2 } from "lucide-react";
import { InlineAlert } from "@/components/InlineAlert";
import { Replay } from "@/components/form-coach/Replay";
import { UNTIDY } from "@/components/form-coach/paint-body";
import { useCoachVoice } from "@/components/form-coach/useCoachVoice";
import type { Take } from "@/lib/form-coach/takes";
import type { Model } from "@/lib/form-judge/judge";
import { GROUPS, type Group, type MoveId, type ReadyId } from "@/lib/form-judge/moves";
import { faultWords, reasonWords, wordsFor } from "@/lib/form-judge/text";
import { JudgeResult } from "./JudgeResult";
import { useJudgeCamera, type Finished, type Live } from "./useJudgeCamera";

/** A mistake that stays is said again after this many reps, not every time. */
const SAY_AGAIN = 3;
const PLACE_AGAIN_MS = 7_000;
/** A longer line is written smaller, so the picture stays visible. */
const LONG = 36;

type Loaded = { model: Model; guide: Take };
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
/** The trained judge of a movement and one right rep as a drawing. Loaded when the movement is chosen. */
const loadMove = async (move: ReadyId): Promise<Loaded> => {
  const [model, guide] = await Promise.all([loadModel(move), import(`@/lib/form-judge/guides/${move}.json`)]);
  return { model, guide: { issue: null, lines: [], frames: guide.default } as Take };
};

export function JudgeScreen({ lang }: { lang: string }) {
  const { words, lang: spoken } = wordsFor(lang);
  const video = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const { voice, muted, toggle } = useCoachVoice(spoken);
  const [move, setMove] = useState<ReadyId>("squat");
  const group = (Object.keys(GROUPS) as Group[]).find((id) => (GROUPS[id] as readonly ReadyId[]).includes(move))!;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [isMissing, setIsMissing] = useState(false);
  const [set, setSet] = useState<Finished | null>(null);
  const { stage, error, live, facing, start, finish, pick } = useJudgeCamera(video, overlay, bar, setSet);
  const name = words.moves[move];

  useEffect(() => {
    let isCurrent = true;
    setLoaded(null);
    setIsMissing(false);
    loadMove(move).then(
      (next) => {
        if (isCurrent) setLoaded(next);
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
      if (last.isFixed) voice.current?.correction(words.fixed, false);
      else voice.current?.rep(live.reps);
    }
  }, [live, voice, words, move]);

  const place = !live ? null : live.phase === "placing" ? live.placement : live.isLost ? "lost" : live.told === 0 ? "begin" : null;
  const placed = useRef({ line: "", t: -Infinity });
  useEffect(() => {
    if (!place || place === "good") return;
    // A place that lasts only a moment is not worth a word.
    const id = setTimeout(() => {
      const [line, t] = [words[place], performance.now()];
      if (placed.current.line === line && t - placed.current.t < PLACE_AGAIN_MS) return;
      placed.current = { line, t };
      voice.current?.status(line);
    }, place === "begin" ? 0 : 900);
    return () => clearTimeout(id);
  }, [place, voice, words]);

  const begin = (camera = facing) => {
    if (!loaded) return;
    setSet(null);
    said.current = { told: 0, fault: "", times: 0 };
    voice.current?.unlock();
    void start(loaded.model, camera);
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
            <p className="fj__count" aria-label={`${words.reps}: ${live.reps}`}>
              <span key={live.reps} className="fc__pop">{live.reps}</span>
            </p>
            <div ref={bar} className="fj__bar" aria-hidden>
              <i />
            </div>
            <div className="fc__message fj__message" role="status" data-kind={message?.kind}>
              {message ? (
                <div key={`${live.told}${message.line}`} className="fj__line" data-long={message.line.length > LONG}>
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
              blind={(set.side && loaded?.model.blind[set.side]) || []}
              weak={(set.side && loaded?.model.weak[set.side]) || []}
              isAhead={set.side === "ahead"}
              words={words}
            />
          ) : (
            <>
              <fieldset className="fj__moves">
                <legend className="ink-label">{words.pick}</legend>
                <div className="fj__groups">
                  {(Object.keys(GROUPS) as Group[]).map((id) => (
                    <button key={id} type="button" className="touch-44" aria-pressed={group === id} onClick={() => setMove(GROUPS[id][0])}>{words.groups[id]}</button>
                  ))}
                </div>
                {GROUPS[group].map((id) => (
                  <label key={id} className="touch-44">
                    <input type="radio" name="move" checked={move === id} onChange={() => setMove(id)} />
                    <span>{words.moves[id]}</span>
                  </label>
                ))}
              </fieldset>
              <div className="fj__guide">
                <Replay take={loaded?.guide} label={words.right_way} note={words.place[move]} color={UNTIDY} />
              </div>
              <ul className="fj__intro">
                {words.intro.map((line) => <li key={line}>{line}</li>)}
              </ul>
            </>
          )}
        </main>
      )}

      <footer className="fc__foot">
        {isOn ? (
          <button type="button" className="ink-button ink-button--primary w-full" disabled={stage === "loading"} onClick={finish}>{words.finish}</button>
        ) : (
          <>
            <button type="button" className="ink-button ink-button--primary w-full" disabled={!loaded} onClick={() => begin()}>{set ? words.again : words.start}</button>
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

/** What stands on the screen: first whether the person can be seen, then the verdict of the last movement. */
function messageOf(live: Live, words: ReturnType<typeof wordsFor>["words"], move: MoveId): Message {
  const { last } = live;
  if (live.phase === "placing") return { kind: "place", line: live.placement === "good" ? words.ready : words[live.placement] };
  if (live.isLost) return { kind: "unseen", line: words.lost };
  if (!last) return { kind: "place", line: words.begin };
  if (last.kind === "good" && last.small) return { kind: "small", what: words.right_but, line: faultWords(words, move, last.small).cue };
  if (last.kind === "good") return { kind: "right", line: last.isFixed ? words.fixed : words.right };
  if (last.kind === "fault") {
    const { name, cue } = faultWords(words, move, last.faults[0]);
    return { kind: "fix", what: name, line: cue };
  }
  if (last.kind === "unseen" || !last.reason) return { kind: "unseen", line: words.unseen };
  const { name, cue } = reasonWords(words, move, last.reason);
  return { kind: "fix", what: `${words.not_counted}: ${name}`, line: cue };
}
