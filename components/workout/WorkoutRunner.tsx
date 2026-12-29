"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Check, Play, RefreshCw, X } from "lucide-react";
import { FormCheckDialog } from "@/components/form-coach/FormCheckDialog";
import { useCoachVoice } from "@/components/form-coach/useCoachVoice";
import { useOfflineRetry } from "@/hooks/useOfflineRetry";
import { DemoFigure } from "@/components/library/DemoFigure";
import { IS_CAMERA_ON } from "@/lib/form-coach/camera";
import type { LoadedGuide } from "@/components/library/ExerciseGuide";
import { MotionDialog } from "@/components/ui/MotionDialog";
import { apiPost } from "@/lib/api/client";
import { notifyAnalyticsUpdated } from "@/lib/analytics-client-cache";
import { setAlexDraft } from "@/lib/chat/alex-draft";
import type { Known } from "@/lib/form-coach/focus";
import { getInstruction } from "@/lib/form-coach/instruction";
import { fill, loadFormText, type FormText, type LoadedText } from "@/lib/form-coach/load-text";
import { errorToMessage } from "@/lib/i18n/api-error";
import { isRtlLang } from "@/lib/i18n/text-direction";
import { useLang } from "@/lib/lang-context";
import type { LangCode } from "@/lib/lang-context-types";
import { nextAlternative } from "@/lib/training/alternatives";
import { toReport } from "@/lib/training/workout-report";
import {
  addSet,
  correctionOf,
  changeLastSet,
  clock,
  doneOf,
  isFinished,
  isTimed,
  lastLoad,
  loadRun,
  nextOpen,
  restSecondsFor,
  saveLoad,
  saveRun,
  summarizeRun,
  swapInRun,
  toDoneSet,
  type DoneSet,
  type RunExercise,
  type RunSummary,
  type WorkoutRun,
} from "@/lib/training/workout-run";
import { formatLoad, LOAD_MAX, LOAD_STEP, loadIn, loadLabel, loadToKg } from "@/lib/units";
import { RestClock, Stepper, useCountdown } from "./RestPanel";
import { WorkoutResult, type SendState } from "./WorkoutResult";

type Props = {
  /** Where the plan comes from; an unfinished workout of the same plan is continued. */
  source: string;
  title: string;
  exercises: RunExercise[];
  /** The exercise whose start button was pressed; null opens the list. */
  startWith: string | null;
  onClose: () => void;
  /** After every set and every swap. */
  onProgress?: (run: WorkoutRun) => void;
};
type Texts = LoadedText;

const MORE_REST_MS = 15_000;

function Screen({ title, label, lang, closeLabel, onClose, foot, children }: {
  title: string;
  label?: string;
  lang: LangCode;
  closeLabel: string;
  onClose: () => void;
  foot: ReactNode;
  children: ReactNode;
}) {
  return (
    <MotionDialog
      open
      onClose={onClose}
      closeOnBackdrop={false}
      fullBleed
      labelledBy="workout-title"
      className="z-[80]"
      panelClassName="fc"
    >
      <div className="fc__inner" lang={lang} dir={isRtlLang(lang) ? "rtl" : "ltr"}>
        <header className="fc__head">
          <h2 id="workout-title" className="ink-title">
            {title}
            {label ? <span className="ink-meta fc__set">{label}</span> : null}
          </h2>
          <button type="button" className="ink-icon-button touch-44" aria-label={closeLabel} onClick={onClose}>
            <X size={18} aria-hidden />
          </button>
        </header>
        <div className="fc__body">{children}</div>
        <footer className="fc__foot">{foot}</footer>
      </div>
    </MotionDialog>
  );
}

/** Seconds since this set began, for a set without the camera. */
function SetClock({ exercise, text }: { exercise: RunExercise; text: FormText }) {
  const [startedAt] = useState(() => Date.now());
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSeconds(Math.floor((Date.now() - startedAt) / 1000)), 250);
    return () => clearInterval(id);
  }, [startedAt]);
  return (
    <div className="wr-hand">
      {exercise.reps > 0 ? (
        <p className="wr-hand__big">
          {exercise.reps} <small>{text.ui.reps}</small>
        </p>
      ) : null}
      <p className={exercise.reps > 0 ? "wr-hand__clock" : "wr-hand__big"} role="timer">
        {clock(seconds)}
        {exercise.seconds > 0 ? <small>/{clock(exercise.seconds)}</small> : null}
      </p>
    </div>
  );
}

function ExerciseRow({ run, exercise, name, isNext, text, onStart, onSwap }: {
  run: WorkoutRun;
  exercise: RunExercise;
  name: string;
  isNext: boolean;
  text: FormText["ui"];
  onStart: () => void;
  onSwap: () => void;
}) {
  const { unit } = useLang();
  const sets = doneOf(run, exercise.id);
  const dose = exercise.reps || (exercise.seconds ? clock(exercise.seconds) : "");
  const start = sets.length > 0 ? text.resume : text.begin_exercise;
  return (
    <li className="wr-item" data-done={isFinished(run, exercise)} data-next={isNext}>
      <div className="wr-item__text">
        <p className="wr-item__name">{name}</p>
        <p className="ink-meta">
          <bdi dir="ltr">
            {exercise.sets}
            {dose ? `×${dose}` : ""}
          </bdi>
          {exercise.loadKg > 0 ? ` · ${formatLoad(exercise.loadKg, unit)}` : ""}
        </p>
        {exercise.planned && exercise.planned !== exercise.key ? (
          <p className="ink-meta">{fill(text.instead_of, { name: exercise.name })}</p>
        ) : null}
        <p className="wr-dots" role="img" aria-label={fill(text.set_of, { n: sets.length, m: exercise.sets })}>
          {Array.from({ length: Math.max(exercise.sets, sets.length) }, (_, i) => (
            <span key={i} data-done={i < sets.length} />
          ))}
        </p>
      </div>
      {isFinished(run, exercise) ? (
        <Check className="wr-item__check" size={22} aria-hidden />
      ) : (
        <div className="wr-item__actions">
          {exercise.key && sets.length === 0 ? (
            <button type="button" className="ink-button" aria-label={`${text.swap}: ${name}`} onClick={onSwap}>
              <RefreshCw size={15} aria-hidden /> {text.swap}
            </button>
          ) : null}
          <button
            type="button"
            className={`ink-button ${isNext ? "ink-button--primary" : ""}`}
            aria-label={`${start}: ${name}`}
            onClick={onStart}
          >
            <Play size={15} aria-hidden /> {start}
          </button>
        </div>
      )}
    </li>
  );
}

function Runner({ source, title, exercises, startWith, onClose, onProgress, text, lang, guideLang, isMachineGuide }: Props & Texts) {
  const { t, unit } = useLang();
  const router = useRouter();
  const sound = useCoachVoice(lang);
  const person = useRef<Known | null>(null);
  const { ui } = text;
  const [run, setRun] = useState<WorkoutRun>(
    () =>
      loadRun(source) ?? {
        startedAt: Date.now(),
        exercises: exercises.map((exercise) => ({ ...exercise, loadKg: exercise.loadKg || lastLoad(exercise.key) })),
        done: {},
      },
  );
  const [activeId, setActiveId] = useState<string | null>(startWith);
  const [byHand, setByHand] = useState(false);
  /** The break after a set; null while a set is being done. */
  const [rest, setRest] = useState<{ until: number; total: number } | null>(null);
  const [go, setGo] = useState(0);
  const [isSure, setIsSure] = useState(false);
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [send, setSend] = useState<SendState>("sending");

  useEffect(() => {
    if (!summary && Object.keys(run.done).length > 0) saveRun(source, run);
  }, [run, source, summary]);

  const progress = useRef(onProgress);
  useEffect(() => {
    progress.current = onProgress;
  });
  useEffect(() => {
    progress.current?.(run);
  }, [run]);

  const nameOf = (exercise: RunExercise) =>
    exercise.planned && exercise.planned !== exercise.key
      ? t(exercise.key as "library.ex.gym.bench_press")
      : exercise.name;

  const active = run.exercises.find(({ id }) => id === activeId) ?? null;
  const guide = useMemo<LoadedGuide | null>(() => {
    const instruction = active?.key ? getInstruction(active.key) : null;
    if (instruction && instruction.level !== "timer" && !IS_CAMERA_ON) return null;
    return instruction && text.exercises[instruction.textKey] ? { instruction, text, lang, guideLang, isMachineGuide } : null;
  }, [active?.key, guideLang, isMachineGuide, lang, text]);
  const done = active ? doneOf(run, active.id) : [];
  const isOver = active !== null && done.length >= active.sets;
  const isResting = rest !== null || isOver;

  const open = (exercise: RunExercise) => {
    sound.voice.current?.unlock();
    setRest(null);
    setGo(0);
    setIsSure(false);
    setActiveId(exercise.id);
  };
  const leave = () => {
    setRest(null);
    setGo(0);
    setActiveId(null);
  };

  const record = (set: DoneSet) => {
    if (!active) return;
    const isLast = done.length + 1 >= active.sets;
    setRun((before) => addSet(before, active.id, set));
    saveLoad(active.key, active.loadKg);
    const wrong = correctionOf(set);
    if (wrong && !isLast) sound.voice.current?.talk(text.advice[wrong.advice]);
    else sound.talk(isLast ? "exercise_done" : "rest", text.talk);
    const total = restSecondsFor(active) * 1000;
    setRest(isLast ? null : { until: Date.now() + total, total });
  };
  const startNext = () => {
    if (!active) return;
    setRest(null);
    const wrong = correctionOf(done.at(-1));
    if (wrong) sound.voice.current?.talk(text.issues[wrong.cue].cue);
    else sound.talk(done.length + 1 >= active.sets ? "last_set" : "set_go", text.talk);
    setGo((before) => before + 1);
  };
  const left = useCountdown(rest?.until ?? null, () => sound.talk("rest_soon", text.talk), startNext);

  const setLoad = (loadKg: number) => {
    if (!active) return;
    saveLoad(active.key, loadKg);
    setRun((before) => {
      const list = before.exercises.map((item) => (item.id === active.id ? { ...item, loadKg } : item));
      const next = { ...before, exercises: list };
      // Right after a set, the weight of that set is being corrected as well.
      return isResting ? changeLastSet(next, active.id, { loadKg }) : next;
    });
  };
  const swap = ({ id, key, planned }: RunExercise) => {
    if (!key) return;
    const next = nextAlternative(planned ?? key, key);
    setRun((before) => swapInRun(before, id, next, lastLoad(next)));
  };

  const deliver = useCallback(
    async (finished: WorkoutRun, totals: RunSummary) => {
      setSend("sending");
      try {
        await apiPost(
          "/api/workout/session",
          {
            status: "completed",
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            sets: finished.exercises.flatMap(({ id, key }) =>
              key
                ? doneOf(finished, id).map((set) => ({
                    exerciseKey: key,
                    reps: Math.min(50, isTimed(key) ? Math.round(set.seconds) : set.reps),
                    loadKg: set.loadKg,
                  }))
                : [],
            ),
            report: toReport(finished, totals.minutes),
          },
          { "Idempotency-Key": `workout-run-${finished.startedAt}` },
        );
        saveRun(source, null);
        notifyAnalyticsUpdated();
        setSend("sent");
      } catch (error) {
        setSend({ error: errorToMessage(error, t) || ui.send_failed });
      }
    },
    [source, t, ui.send_failed],
  );

  // The connection is back while the result is still on screen.
  useOfflineRetry(() => {
    if (summary && typeof send === "object") void deliver(run, summary);
  });

  const finish = () => {
    if (Object.keys(run.done).length === 0) return onClose();
    if (nextOpen(run) && !isSure) return setIsSure(true);
    const totals = summarizeRun(run, Date.now());
    leave();
    setSummary(totals);
    if (totals.verdict === "started") sound.voice.current?.talk(ui.verdict_started_why);
    else sound.talk("workout_done", text.talk);
    void deliver(run, totals);
  };

  if (summary) {
    return (
      <Screen
        title={ui.congrats}
        lang={lang}
        closeLabel={ui.close}
        onClose={onClose}
        foot={
          <>
            <button
              type="button"
              className="ink-button ink-button--primary w-full"
              onClick={() => {
                setAlexDraft(ui.alex_draft);
                onClose();
                router.push("/chat/alex");
              }}
            >
              {ui.ask_alex}
            </button>
            <button type="button" className="ink-button w-full" onClick={onClose}>
              {ui.done}
            </button>
          </>
        }
      >
        <WorkoutResult
          run={run}
          summary={summary}
          text={text}
          send={send}
          nameOf={nameOf}
          lang={lang}
          onRetry={() => void deliver(run, summary)}
        />
      </Screen>
    );
  }

  if (!active) {
    const upNext = nextOpen(run);
    const planned = run.exercises.reduce((sum, { sets }) => sum + sets, 0);
    const ready = run.exercises.reduce((sum, { id, sets }) => sum + Math.min(sets, doneOf(run, id).length), 0);
    return (
      <Screen
        title={title}
        lang={lang}
        closeLabel={ui.close}
        onClose={onClose}
        foot={
          <button type="button" className={`ink-button w-full ${upNext ? "" : "ink-button--primary"}`} onClick={finish}>
            {isSure && upNext ? ui.finish_anyway : ui.finish_workout}
          </button>
        }
      >
        <div
          className="wr-progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={planned}
          aria-valuenow={ready}
          aria-label={ui.sets}
        >
          <span style={{ transform: `scaleX(${planned > 0 ? ready / planned : 0})` }} />
        </div>
        <ol className="wr-list">
          {run.exercises.map((exercise) => (
            <ExerciseRow
              key={exercise.id}
              run={run}
              exercise={exercise}
              name={nameOf(exercise)}
              isNext={exercise === upNext}
              text={ui}
              onStart={() => open(exercise)}
              onSwap={() => swap(exercise)}
            />
          ))}
        </ol>
        {ready > 0 ? <p className="ink-meta">{ui.kept}</p> : null}
      </Screen>
    );
  }

  const name = nameOf(active);
  const label = fill(ui.set_of, { n: Math.min(active.sets, done.length + (isResting ? 0 : 1)), m: active.sets });
  const last = done.at(-1);
  const upcoming = nextOpen(run, active.id);
  const load = (
    <Stepper
      label={loadLabel(ui.weight, unit)}
      value={loadIn(active.loadKg, unit)}
      step={LOAD_STEP[unit]}
      max={LOAD_MAX[unit]}
      snap={unit === "imperial"}
      text={ui}
      onChange={(value) => setLoad(loadToKg(value, unit))}
    />
  );
  const after = (
    <div className="wr-after">
      {isOver ? (
        <div className="wr-cheer">
          <Check size={28} aria-hidden />
          <p className="wr-result__verdict">{ui.congrats}</p>
          <p>{ui.all_sets}</p>
        </div>
      ) : (
        <>
          <RestClock left={left} total={rest ? rest.total / 1000 : 0} text={ui} />
          <p className="ink-meta">{ui.auto_next}</p>
        </>
      )}
      <div className="wr-steppers">
        {last && !isTimed(active.key) && active.seconds === 0 ? (
          <Stepper
            label={ui.reps}
            value={last.reps}
            step={1}
            max={50}
            text={ui}
            onChange={(reps) => setRun((before) => changeLastSet(before, active.id, { reps }))}
          />
        ) : null}
        {load}
      </div>
    </div>
  );
  const foot = isOver ? (
    <>
      <button
        type="button"
        className="ink-button ink-button--primary w-full"
        onClick={upcoming ? () => open(upcoming) : finish}
      >
        {upcoming ? `${ui.next_exercise}: ${nameOf(upcoming)}` : ui.finish_workout}
      </button>
      <button type="button" className="ink-button w-full" onClick={leave}>
        {ui.done}
      </button>
    </>
  ) : (
    <>
      <button type="button" className="ink-button ink-button--primary w-full" onClick={startNext}>
        {ui.start_now}
      </button>
      <div className="wr-pair">
        <button
          type="button"
          className="ink-button"
          onClick={() =>
            setRest((now) => now && { until: now.until + MORE_REST_MS, total: now.total + MORE_REST_MS })
          }
        >
          {ui.more_rest}
        </button>
        <button type="button" className="ink-button" onClick={leave}>
          {ui.finish_exercise}
        </button>
      </div>
    </>
  );

  if (guide && !byHand) {
    return (
      <FormCheckDialog
        key={`${active.id}-${active.key}`}
        guide={guide}
        name={name}
        targetReps={active.reps}
        targetSeconds={active.seconds}
        onClose={leave}
        series={{
          label,
          sound,
          person,
          go,
          before: load,
          after,
          foot,
          onSet: (result) => {
            const set = toDoneSet(result, active.loadKg);
            // Where the camera only keeps the time, the planned reps are the best guess; they can be corrected.
            record(result.level === "timer" && active.reps > 0 ? { ...set, reps: active.reps } : set);
          },
          onByHand: () => setByHand(true),
        }}
      />
    );
  }
  const reps = active.seconds > 0 || isTimed(active.key) ? 0 : active.reps;
  return (
    <Screen
      title={name}
      label={label}
      lang={lang}
      closeLabel={ui.close}
      onClose={leave}
      foot={
        isResting ? (
          foot
        ) : (
          <HandButtons
            key={done.length}
            text={ui}
            onDone={(seconds) => record({ reps, seconds, loadKg: active.loadKg, clean: null, issues: [] })}
            onCamera={guide ? () => setByHand(false) : null}
          />
        )
      }
    >
      {isResting ? after : (
        <>
          {active.key ? <DemoFigure exerciseKey={active.key} label={name} /> : null}
          <SetClock key={done.length} exercise={active} text={text} />
        </>
      )}
    </Screen>
  );
}

function HandButtons({ text, onDone, onCamera }: {
  text: FormText["ui"];
  onDone: (seconds: number) => void;
  onCamera: (() => void) | null;
}) {
  const [startedAt] = useState(() => Date.now());
  return (
    <>
      <button
        type="button"
        className="ink-button ink-button--primary w-full"
        onClick={() => onDone(Math.round((Date.now() - startedAt) / 1000))}
      >
        {text.set_done}
      </button>
      {onCamera ? (
        <button type="button" className="ink-button w-full" onClick={onCamera}>
          {text.by_camera}
        </button>
      ) : null}
    </>
  );
}

/** A whole workout: every exercise of the plan, set by set, with the camera or without. */
export function WorkoutRunner(props: Props) {
  const { lang } = useLang();
  const [loaded, setLoaded] = useState<Texts | null>(null);
  useEffect(() => {
    let isOpen = true;
    void loadFormText(lang).then((found) => {
      if (isOpen) setLoaded(found);
    });
    return () => {
      isOpen = false;
    };
  }, [lang]);
  return loaded ? <Runner {...props} {...loaded} /> : null;
}
