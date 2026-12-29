"use client";

import { useEffect, useRef, useState, type MouseEvent, type ReactNode, type RefObject } from "react";
import { Check, Flame, Lock, SwitchCamera, TriangleAlert, Volume2, VolumeX, Wand2, X } from "lucide-react";
import { InlineAlert } from "@/components/InlineAlert";
import { DemoCorner } from "@/components/library/DemoCorner";
import { DemoFigure } from "@/components/library/DemoFigure";
import type { LoadedGuide } from "@/components/library/ExerciseGuide";
import { MotionDialog } from "@/components/ui/MotionDialog";
import { isRtlLang } from "@/lib/i18n/text-direction";
import { clock } from "@/lib/training/workout-run";
import { fill } from "@/lib/form-coach/load-text";
import type { Known } from "@/lib/form-coach/focus";
import { WORKS_ONE_SIDE } from "@/lib/form-coach/places";
import type { Take } from "@/lib/form-coach/takes";
import { createTalker } from "@/lib/form-coach/talk";
import type { SetResult } from "@/lib/form-coach/types";
import { SetResultView } from "./SetResultView";
import { useCoachVoice, type CoachVoice } from "./useCoachVoice";
import { useFormCamera } from "./useFormCamera";

/** Several sets in a row, as part of a workout. The camera rests between them. */
export type Series = {
  /** "Set 2/4", next to the name. */
  label: string;
  /** One voice for the whole workout. */
  sound: CoachVoice;
  /** Who does this workout, remembered from set to set until it is closed. */
  person: RefObject<Known | null>;
  /** Goes up when the next set has to start by itself. */
  go: number;
  /** Shown before the first set, for example the weight. */
  before: ReactNode;
  /** Shown after a set, above what the camera saw. */
  after: ReactNode;
  /** Its buttons. */
  foot: ReactNode;
  onSet: (result: SetResult) => void;
  /** Leaves the camera and does the exercise without it. */
  onByHand: () => void;
};

type Props = {
  guide: LoadedGuide;
  name: string;
  /** Planned reps of the set, 0 when unknown. */
  targetReps: number;
  /** Planned seconds, for exercises that are held. */
  targetSeconds?: number;
  onClose: () => void;
  /** Puts the counted reps into the workout log form. */
  onUseReps?: (reps: number) => void;
  series?: Series;
};

/** How long an encouraging line stays on the screen. */
const LINE_MS = 3_500;
const TALK_MS = 400;
/** "I cannot see you" and the like must last this long before they are shown and said. */
const STEADY_MS = 700;
/** While it is still open who of several people trains, the first choice may be somebody who walks by. */
const UNSURE_STEADY_MS = 1_600;
/** The same hint is not spoken again before this. */
const SAY_AGAIN_MS = 9_000;
/** From this many clean reps in a row on, the row is shown. */
const STREAK_FROM = 3;
/** Longer lines are written smaller. */
const LONG_LINE = 72;

/** A value once it has stayed the same for a moment, so nothing flashes up or is said for a blink. */
function useSteady<T>(value: T, ms: number): T {
  const [steady, setSteady] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setSteady(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return steady;
}

export function FormCheckDialog({ guide, name, targetReps, targetSeconds = 0, onClose, onUseReps, series }: Props) {
  const { instruction, text, lang, guideLang } = guide;
  const { ui, status, issues } = text;
  const isTimer = instruction.level === "timer";
  const isReps = instruction.mode === "reps" && !isTimer;
  const video = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const ownSound = useCoachVoice(lang);
  const { voice, muted, toggle: toggleSound, talk } = series?.sound ?? ownSound;
  const [result, setResult] = useState<SetResult | null>(null);
  const [timerStart, setTimerStart] = useState<number | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [spoken, setSpoken] = useState<string | null>(null);
  const target = isReps ? targetReps : 0;
  const [takes, setTakes] = useState<Take[]>([]);
  const deliver = (measured: SetResult, recorded: Take[] = []) => {
    setResult(measured);
    setTakes(recorded);
    // A set that never began is not a set.
    if (isReps ? measured.reps.counted > 0 : measured.seconds > 2) series?.onSet(measured);
  };
  const ownPerson = useRef<Known | null>(null);
  const camera = useFormCamera(instruction, video, overlay, deliver, target, series?.person ?? ownPerson);
  const { live, stage } = camera;

  useEffect(() => {
    if (timerStart === null) return;
    const id = setInterval(() => setSeconds(Math.floor((Date.now() - timerStart) / 1000)), 250);
    return () => clearInterval(id);
  }, [timerStart]);

  // Say what a whole rep looks like instead of silently not counting.
  const reachCheck = instruction.checks.find(({ detect }) => detect.by === "reach" && detect.end === "turn");
  const wholeRep = reachCheck
    ? issues[reachCheck.id].cue
    : guideLang === lang
      ? text.exercises[instruction.textKey].good
      : issues.partial_top.cue;
  const hint = live?.tooShort ? wholeRep : null;
  const noticed = !live
    ? null
    : live.tooDark && live.phase === "waiting"
      ? "too_dark"
      : live.status;
  const steadyNotice = useSteady(noticed, live?.isCrowded && !live.isSure ? UNSURE_STEADY_MS : STEADY_MS);
  // "Ready, begin" must not come late, and nothing old may stay.
  const notice = noticed === "begin" || noticed === null ? noticed : noticed === steadyNotice ? noticed : null;
  // "Move" alone leaves the question where to.
  const noticeLine = notice === null ? null : notice === "move" ? `${status.move} ${text.view[instruction.view]}` : status[notice];
  const reps = live?.reps ?? 0;
  const isTimeUp = !isReps && targetSeconds > 0 && (isTimer ? seconds : (live?.seconds ?? 0)) >= targetSeconds;
  const milestone = isTimeUp ? "target" : !target ? null : reps === target ? "target" : target >= 5 && reps === target - 2 ? "last_two" : null;

  // What is on the screen: not being seen first, then mistakes, then everything pleasant.
  const wrong = live?.fault ?? live?.cue ?? null;
  const message = !live
    ? null
    : notice === "lost" || notice === "move"
      ? { kind: "status", line: noticeLine }
      : wrong || hint
        ? { kind: wrong && live.isFirm ? "firm" : "gentle", line: wrong ? issues[wrong].cue : hint }
        : live.praise
          ? { kind: "good", line: status.fixed }
          : notice
            ? { kind: "status", line: noticeLine }
            : milestone
              ? { kind: "good", line: status[milestone] }
              : spoken
                ? { kind: "good", line: spoken }
                : null;

  const [touch, setTouch] = useState<{ x: number; y: number; id: number } | null>(null);
  const said = useRef({ reps: 0, cueCount: 0, praiseCount: 0 });
  const isSure = live?.isSure ?? false;
  // Also when the person is lost in the middle of a set: a tap brings them back.
  const isWhoShown = live !== null && live.isCrowded && (!isSure || notice === "lost");
  // Said only before the set: later it would talk over the count.
  useEffect(() => {
    if (isSure && said.current.reps === 0 && live?.phase === "waiting") voice.current?.status(ui.locked);
    // Once, at the moment it becomes sure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSure]);
  const share = live === null ? null : target ? Math.min(1, reps / target) : !isReps && targetSeconds ? Math.min(1, live.seconds / targetSeconds) : null;
  const cue = live?.cue ?? null;
  const cueCount = live?.cueCount ?? 0;
  const praiseCount = live?.praiseCount ?? 0;
  const [talker, setTalker] = useState(createTalker);
  useEffect(() => {
    const before = said.current;
    said.current = { reps, cueCount, praiseCount };
    // One line per moment, the most important one.
    const isCorrection = cue !== null && cueCount > before.cueCount;
    if (isCorrection) {
      const line = issues[cue].cue;
      voice.current?.correction(live?.isFirm ? `${ui.firm}! ${line}` : line, live?.isFirm ?? false);
    }
    else if (reps > before.reps && milestone) voice.current?.status(status[milestone]);
    else if (praiseCount > before.praiseCount) voice.current?.status(status.fixed);
    else {
      if (reps > before.reps) voice.current?.rep(reps);
      return;
    }
    talker.spoke(performance.now());
    // The counters say when to speak; a new text alone must not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reps, cueCount, praiseCount]);

  useEffect(() => {
    if (isTimeUp) voice.current?.status(status.target);
  }, [isTimeUp, status, voice]);

  useEffect(() => {
    if (hint) voice.current?.correction(hint, false);
  }, [hint, voice]);

  const told = useRef({ line: "", t: -Infinity });
  useEffect(() => {
    const t = performance.now();
    if (!noticeLine || (told.current.line === noticeLine && t - told.current.t < SAY_AGAIN_MS)) return;
    told.current = { line: noticeLine, t };
    voice.current?.status(noticeLine);
  }, [noticeLine, voice]);

  // Encouragement in the silence between the corrections.
  const moment = useRef({ live, isBusy: false });
  useEffect(() => {
    moment.current = { live, isBusy: message !== null && message.kind !== "good" };
  });
  useEffect(() => {
    if (stage !== "live") return;
    const id = setInterval(() => {
      const { live: now, isBusy } = moment.current;
      if (now?.phase !== "running") return;
      const { reps: done, repSeconds } = now;
      const next = talker.next({ t: performance.now(), reps: done, target, repSeconds, isBusy, isHold: !isReps });
      if (next) setSpoken(talk(next, text.talk));
    }, TALK_MS);
    return () => clearInterval(id);
  }, [stage, talker, talk, target, isReps, text.talk]);
  useEffect(() => {
    if (!spoken) return;
    const id = setTimeout(() => setSpoken(null), LINE_MS);
    return () => clearTimeout(id);
  }, [spoken]);

  const begin = () => {
    setResult(null);
    setSpoken(null);
    setTalker(createTalker());
    said.current = { reps: 0, cueCount: 0, praiseCount: 0 };
    voice.current?.unlock();
    if (isTimer) {
      setSeconds(0);
      setTimerStart(Date.now());
    } else {
      void camera.start(camera.facing);
    }
  };

  const stopTimer = async () => {
    const { summarizeSet } = await import("@/lib/form-coach/result");
    const total = Math.round((Date.now() - (timerStart ?? Date.now())) / 1000);
    setTimerStart(null);
    deliver(summarizeSet(instruction, { units: [], seconds: total, tempo: null, visibility: 0 }));
  };

  /** Somebody else was chosen: a tap says who trains. */
  const tap = (event: MouseEvent<HTMLDivElement>) => {
    const picture = video.current;
    if (!picture?.videoWidth || !live) return;
    const frame = event.currentTarget.getBoundingClientRect();
    const scale = Math.min(frame.width / picture.videoWidth, frame.height / picture.videoHeight);
    const across = (event.clientX - frame.left - frame.width / 2) / (picture.videoWidth * scale);
    const down = (event.clientY - frame.top - frame.height / 2) / (picture.videoHeight * scale);
    if (Math.abs(across) > 0.5 || Math.abs(down) > 0.5) return;
    setTouch({ x: event.clientX - frame.left, y: event.clientY - frame.top, id: event.timeStamp });
    camera.pick({ x: 0.5 + (camera.facing === "user" ? -across : across), y: 0.5 + down });
  };

  const go = series?.go ?? 0;
  useEffect(() => {
    if (go > 0) begin();
    // Only the signal starts a set.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [go]);

  const isCounted = result !== null && (isReps ? result.reps.counted > 0 : result.seconds > 2);
  const running = timerStart !== null || stage !== "idle";

  return (
    <MotionDialog open onClose={onClose} closeOnBackdrop={false} fullBleed labelledBy="form-check-title" className="z-[80]" panelClassName="fc">
      {/* The guide can fall back to English, so it carries its own language and direction. */}
      <div className="fc__inner" lang={lang} dir={isRtlLang(lang) ? "rtl" : "ltr"}>
        <header className="fc__head">
          <h2 id="form-check-title" className="ink-title">
            {result && !series ? ui.result : name}
            {series ? <span className="ink-meta fc__set">{series.label}</span> : null}
          </h2>
          {running && !isTimer ? (
            <>
              <button
                type="button"
                className="ink-icon-button touch-44"
                aria-label={ui.switch_camera}
                disabled={stage !== "live" || live?.phase === "running"}
                onClick={() => void camera.start(camera.facing === "user" ? "environment" : "user")}
              >
                <SwitchCamera size={18} aria-hidden />
              </button>
              <button
                type="button"
                className="ink-icon-button touch-44"
                aria-label={muted ? ui.sound_off : ui.sound_on}
                onClick={toggleSound}
              >
                {muted ? <VolumeX size={18} aria-hidden /> : <Volume2 size={18} aria-hidden />}
              </button>
            </>
          ) : null}
          <button type="button" className="ink-icon-button touch-44" aria-label={ui.close} onClick={onClose}>
            <X size={18} aria-hidden />
          </button>
        </header>

        {/* Stays mounted: the camera needs the element before the picture is shown. */}
        <div className="fc__stage" hidden={stage === "idle"} data-mirrored={camera.facing === "user"} onClick={tap}>
          <video ref={video} className="fc__video" playsInline muted />
          <canvas ref={overlay} className="fc__overlay" aria-hidden />
          {stage === "loading" ? <p className="fc__loading" role="status">{ui.loading}</p> : null}
          {live ? (
            <>
              <div className="fc__tint" data-on={live.lines.length > 0} aria-hidden />
              {touch ? <span key={touch.id} className="fc__touch" style={{ left: touch.x, top: touch.y }} onAnimationEnd={() => setTouch(null)} aria-hidden /> : null}
              <div className="fc__dial" aria-hidden>
                {share === null ? null : (
                  <svg viewBox="0 0 100 100">
                    <circle cx="50" cy="50" r="45" pathLength="1" />
                    {/* At zero the round end would still leave a dot. */}
                    {share > 0 ? <circle cx="50" cy="50" r="45" pathLength="1" style={{ strokeDashoffset: 1 - share }} /> : null}
                  </svg>
                )}
                <p className="fc__count" data-long={!isReps}>
                  <span key={isReps ? live.reps : "clock"} className="fc__pop">
                    {isReps ? live.reps : clock(live.seconds)}
                  </span>
                  {target ? <small>/{target}</small> : null}
                  {!isReps && targetSeconds ? <small>/{clock(targetSeconds)}</small> : null}
                </p>
              </div>
              <div className="fc__chips">
                <DemoCorner exerciseKey={instruction.key} label={name} reps={live.reps} />
                {isSure ? (
                  <p className="fc__chip fc__chip--sure">
                    <Lock aria-hidden />
                    {ui.locked}
                  </p>
                ) : null}
                {isReps && live.cleanInARow >= STREAK_FROM ? (
                  <p className="fc__chip fc__chip--streak" aria-label={`${ui.clean_reps}: ${live.cleanInARow}`}>
                    <Flame aria-hidden />
                    <span key={live.cleanInARow} className="fc__pop">
                      {live.cleanInARow}
                    </span>
                  </p>
                ) : null}
                {isWhoShown ? <p className="fc__chip fc__chip--text">{status.one_person}</p> : null}
                {!isWhoShown && live.phase === "running" && live.checking && live.checking.can < live.checking.all ? (
                  <p className="fc__chip fc__chip--text fc__chip--quiet">
                    {fill(ui.from_here, { n: live.checking.can, m: live.checking.all })}
                  </p>
                ) : null}
              </div>
              <div className="fc__message" role="status" data-kind={message?.kind} data-long={(message?.line?.length ?? 0) > LONG_LINE}>
                {message ? (
                  <>
                    {message.kind === "firm" ? <TriangleAlert aria-hidden /> : null}
                    {message.kind === "gentle" ? <Wand2 aria-hidden /> : null}
                    {message.kind === "good" ? <Check aria-hidden /> : null}
                    <p>
                      {message.kind === "firm" || message.kind === "gentle" ? <small>{ui[message.kind]}</small> : null}
                      {message.line}
                    </p>
                  </>
                ) : null}
              </div>
            </>
          ) : null}
        </div>

        {timerStart !== null ? (
          <p className="fc__timer" role="timer">
            {clock(seconds)}
            {targetSeconds ? <small>/{clock(targetSeconds)}</small> : null}
          </p>
        ) : null}

        {!running ? (
          <div className="fc__body">
            {camera.error ? <InlineAlert variant="error" message={ui[camera.error]} /> : null}
            {series ? (result ? series.after : series.before) : null}
            {result ? (
              <SetResultView guide={guide} result={result} takes={takes} hasRest={!series} />
            ) : (
              <>
                <DemoFigure exerciseKey={instruction.key} label={name} />
                <ul className="fc-intro">
                  {isTimer ? (
                    <li>{text.level.timer}</li>
                  ) : (
                    <>
                      <li>
                        {text.view[instruction.view]} {WORKS_ONE_SIDE.has(instruction.key) ? ui.one_side : ui.any_place}
                      </li>
                      <li>{text.level[instruction.level]}</li>
                      {instruction.checks.length > 0 ? <li>{ui.cam_red}</li> : null}
                      <li>{status.one_person}</li>
                      <li>
                        {ui.cam_private} {series ? ui.cam_summary : null}
                      </li>
                      <li>{ui.cam_download}</li>
                      <li>{ui.cam_trial}</li>
                    </>
                  )}
                </ul>
              </>
            )}
            {!result && !isTimer && camera.canBeExact ? (
              <label className="fc-exact touch-44">
                <input
                  type="checkbox"
                  checked={camera.isExact}
                  onChange={(event) => camera.chooseExact(event.target.checked)}
                />
                <span>
                  <b>{ui.exact}</b>
                  {ui.exact_hint}
                </span>
              </label>
            ) : null}
          </div>
        ) : null}

        <footer className="fc__foot">
          {running ? (
            <button
              type="button"
              className="ink-button ink-button--primary w-full"
              disabled={stage === "loading"}
              onClick={isTimer ? () => void stopTimer() : camera.finish}
            >
              {ui.finish}
            </button>
          ) : series && isCounted ? (
            series.foot
          ) : (
            <>
              {onUseReps && result && result.reps.counted > 0 ? (
                <button
                  type="button"
                  className="ink-button ink-button--primary w-full"
                  onClick={() => onUseReps(result.reps.counted)}
                >
                  {ui.use_reps}
                </button>
              ) : null}
              <button
                type="button"
                className={`ink-button w-full ${onUseReps && result && result.reps.counted > 0 ? "" : "ink-button--primary"}`}
                onClick={begin}
              >
                {result ? ui.again : ui.start}
              </button>
              {series && !result && !isTimer ? (
                <button type="button" className="ink-button w-full" onClick={series.onByHand}>
                  {ui.by_hand}
                </button>
              ) : null}
            </>
          )}
        </footer>
      </div>
    </MotionDialog>
  );
}
