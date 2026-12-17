"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { SwitchCamera, TriangleAlert, Volume2, VolumeX, X } from "lucide-react";
import { InlineAlert } from "@/components/InlineAlert";
import type { LoadedGuide } from "@/components/library/ExerciseGuide";
import { MotionDialog } from "@/components/ui/MotionDialog";
import { isRtlLang } from "@/lib/lang-context";
import { clock } from "@/lib/training/workout-run";
import { fill } from "@/lib/form-coach/load-text";
import { createTalker } from "@/lib/form-coach/talk";
import type { SetResult } from "@/lib/form-coach/types";
import { useCoachVoice, type CoachVoice } from "./useCoachVoice";
import { useFormCamera } from "./useFormCamera";

/** Several sets in a row, as part of a workout. The camera rests between them. */
export type Series = {
  /** "Set 2/4", next to the name. */
  label: string;
  /** One voice for the whole workout. */
  sound: CoachVoice;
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


/** Time since the set ended, so the next one does not start too early. */
function useSecondsSince(start: number): number {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 250);
    return () => clearInterval(id);
  }, [start]);
  return seconds;
}

function ResultView({ guide, result, hasRest }: { guide: LoadedGuide; result: SetResult; hasRest: boolean }) {
  const { ui, issues, advice } = guide.text;
  const [endedAt] = useState(() => Date.now());
  const rest = useSecondsSince(endedAt);
  const isReps = guide.instruction.mode === "reps" && result.level !== "timer";
  const enoughData = result.advice !== "not_enough_data";
  // With no check left, only the count is known, so the set is not called good or clean.
  const judged =
    result.level !== "timer" && enoughData && guide.instruction.checks.some(({ id }) => !result.notChecked.includes(id));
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
      {result.issues.map(({ id, reps }) => (
        <section key={id} className="fc-issue">
          <h3 className="ink-heading">
            {issues[id].what}
            {isReps ? (
              <span className="ink-meta">
                {ui.reps}: {reps}/{result.reps.counted}
              </span>
            ) : null}
          </h3>
          <p>{issues[id].why}</p>
          <p className="fc-issue__cue">{issues[id].cue}</p>
        </section>
      ))}
      {judged && result.issues.length === 0 ? <p>{ui.no_issues}</p> : null}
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
  const deliver = (measured: SetResult) => {
    setResult(measured);
    // A set that never began is not a set.
    if (isReps ? measured.reps.counted > 0 : measured.seconds > 2) series?.onSet(measured);
  };
  const camera = useFormCamera(instruction, video, overlay, deliver, target);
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
  const notice = !live
    ? null
    : live.tooDark && live.phase === "waiting"
      ? "too_dark"
      : live.status;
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
        ? { kind: "wrong", line: wrong ? issues[wrong].cue : hint }
        : live.praise
          ? { kind: "good", line: status.fixed }
          : notice
            ? { kind: "status", line: noticeLine }
            : milestone
              ? { kind: "good", line: status[milestone] }
              : spoken
                ? { kind: "good", line: spoken }
                : null;

  const cue = live?.cue ?? null;
  const cueCount = live?.cueCount ?? 0;
  const praiseCount = live?.praiseCount ?? 0;
  const said = useRef({ reps: 0, cueCount: 0, praiseCount: 0 });
  const [talker, setTalker] = useState(createTalker);
  useEffect(() => {
    const before = said.current;
    said.current = { reps, cueCount, praiseCount };
    // One line per moment, the most important one.
    const isCorrection = cue !== null && cueCount > before.cueCount;
    if (isCorrection) voice.current?.correction(issues[cue].cue);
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
    if (hint) voice.current?.correction(hint);
  }, [hint, voice]);

  useEffect(() => {
    if (noticeLine) voice.current?.status(noticeLine);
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
        <div className="fc__stage" hidden={stage === "idle"} data-mirrored={camera.facing === "user"}>
          <video ref={video} className="fc__video" playsInline muted />
          <canvas ref={overlay} className="fc__overlay" aria-hidden />
          {stage === "loading" ? <p className="fc__loading" role="status">{ui.loading}</p> : null}
          {live ? (
            <>
              <div className="fc__tint" data-on={live.lines.length > 0} aria-hidden />
              <p className="fc__count" aria-hidden>
                {isReps ? live.reps : clock(live.seconds)}
                {target ? <small>/{target}</small> : null}
                {!isReps && targetSeconds ? <small>/{clock(targetSeconds)}</small> : null}
              </p>
              {live.checking && live.checking.can < live.checking.all ? (
                <p className="fc__seen">{fill(ui.from_here, { n: live.checking.can, m: live.checking.all })}</p>
              ) : null}
              <p className="fc__message" role="status" data-kind={message?.kind}>
                {message?.kind === "wrong" ? <TriangleAlert aria-hidden /> : null}
                {message ? <span>{message.line}</span> : null}
              </p>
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
              <ResultView guide={guide} result={result} hasRest={!series} />
            ) : (
              <ul className="fc-intro">
                {isTimer ? (
                  <li>{text.level.timer}</li>
                ) : (
                  <>
                    <li>
                      {text.view[instruction.view]} {ui.any_place}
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
