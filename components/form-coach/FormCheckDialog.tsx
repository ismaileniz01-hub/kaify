"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SwitchCamera, Volume2, VolumeX, X } from "lucide-react";
import { InlineAlert } from "@/components/InlineAlert";
import type { LoadedGuide } from "@/components/library/ExerciseGuide";
import { MotionDialog } from "@/components/ui/MotionDialog";
import { isRtlLang } from "@/lib/lang-context";
import type { SetResult } from "@/lib/form-coach/types";
import { createVoice, type Voice } from "@/lib/form-coach/voice";
import { useFormCamera } from "./useFormCamera";

type Props = {
  guide: LoadedGuide;
  name: string;
  onClose: () => void;
  /** Puts the counted reps into the workout log form. */
  onUseReps: (reps: number) => void;
};

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

function ResultView({ guide, result }: { guide: LoadedGuide; result: SetResult }) {
  const { ui, issues, advice } = guide.text;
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
        <div>
          <dt className="ink-meta">{ui.time}</dt>
          <dd>{clock(result.seconds)}</dd>
        </div>
      </dl>
      {result.level === "timer" || (enoughData && !judged) ? null : <p className="fc-advice">{advice[result.advice]}</p>}
      {result.issues.map(({ id }) => (
        <section key={id} className="fc-issue">
          <h3 className="ink-heading">{issues[id].what}</h3>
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

export function FormCheckDialog({ guide, name, onClose, onUseReps }: Props) {
  const { instruction, text, lang } = guide;
  const { ui, status, issues } = text;
  const isTimer = instruction.level === "timer";
  const isReps = instruction.mode === "reps" && !isTimer;
  const video = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const voice = useRef<Voice | null>(null);
  const [muted, setMuted] = useState(false);
  const [result, setResult] = useState<SetResult | null>(null);
  const [timerStart, setTimerStart] = useState<number | null>(null);
  const [seconds, setSeconds] = useState(0);
  const camera = useFormCamera(instruction, video, overlay, setResult);
  const { live, stage } = camera;

  useEffect(() => {
    const created = createVoice(lang);
    voice.current = created;
    return () => created.close();
  }, [lang]);

  useEffect(() => {
    if (timerStart === null) return;
    const id = setInterval(() => setSeconds(Math.floor((Date.now() - timerStart) / 1000)), 250);
    return () => clearInterval(id);
  }, [timerStart]);

  const reps = live?.reps ?? 0;
  const cue = live?.cue ?? null;
  const cueCount = live?.cueCount ?? 0;
  const message = !live
    ? null
    : live.tooDark && live.phase === "waiting"
      ? "too_dark"
      : live.status;

  useEffect(() => {
    if (cue && cueCount > 0) voice.current?.correction(issues[cue].cue);
    else if (reps > 0) voice.current?.rep(reps);
    // A repeated cue raises cueCount; the cue text itself must not trigger speech.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reps, cueCount]);

  // Say what a whole rep looks like instead of silently not counting.
  const reachCheck = instruction.checks.find(({ detect }) => detect.by === "reach" && detect.end === "turn");
  const wholeRep = reachCheck ? issues[reachCheck.id].cue : text.exercises[instruction.textKey].good;
  const hint = live?.tooShort ? wholeRep : null;
  useEffect(() => {
    if (hint) voice.current?.correction(hint);
  }, [hint]);

  useEffect(() => {
    if (message) voice.current?.status(status[message]);
  }, [message, status]);

  const begin = () => {
    setResult(null);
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
    setResult(summarizeSet(instruction, { units: [], seconds: total, tempo: null, visibility: 0 }));
  };

  const toggleSound = useCallback(() => {
    setMuted((before) => {
      voice.current?.mute(!before);
      return !before;
    });
  }, []);

  const running = timerStart !== null || stage !== "idle";

  return (
    <MotionDialog open onClose={onClose} closeOnBackdrop={false} fullBleed labelledBy="form-check-title" className="z-[80]" panelClassName="fc">
      {/* The guide can fall back to English, so it carries its own language and direction. */}
      <div className="fc__inner" lang={lang} dir={isRtlLang(lang) ? "rtl" : "ltr"}>
        <header className="fc__head">
          <h2 id="form-check-title" className="ink-title">
            {result ? ui.result : name}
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
              <p className="fc__count" aria-hidden>
                {isReps ? live.reps : clock(live.seconds)}
              </p>
              <p className="fc__message" role="status" data-kind={live.cue || hint ? "cue" : "status"}>
                {live.cue ? issues[live.cue].cue : (hint ?? (message ? status[message] : ""))}
              </p>
            </>
          ) : null}
        </div>

        {timerStart !== null ? (
          <p className="fc__timer" role="timer">
            {clock(seconds)}
          </p>
        ) : null}

        {!running ? (
          <div className="fc__body">
            {camera.error ? <InlineAlert variant="error" message={ui[camera.error]} /> : null}
            {result ? (
              <ResultView guide={guide} result={result} />
            ) : (
              <ul className="fc-intro">
                {isTimer ? (
                  <li>{text.level.timer}</li>
                ) : (
                  <>
                    <li>{text.view[instruction.view]}</li>
                    <li>{text.level[instruction.level]}</li>
                    <li>{status.one_person}</li>
                    <li>{ui.cam_private}</li>
                    <li>{ui.cam_download}</li>
                    <li>{ui.cam_trial}</li>
                  </>
                )}
              </ul>
            )}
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
          ) : (
            <>
              {result && result.reps.counted > 0 ? (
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
                className={`ink-button w-full ${result && result.reps.counted > 0 ? "" : "ink-button--primary"}`}
                onClick={begin}
              >
                {result ? ui.again : ui.start}
              </button>
            </>
          )}
        </footer>
      </div>
    </MotionDialog>
  );
}
