"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Maximize2, Play, X } from "lucide-react";
import { apiPost } from "@/lib/api/client";
import { notifyAnalyticsUpdated } from "@/lib/analytics-client-cache";
import { setAlexDraft } from "@/lib/chat/alex-draft";
import { useLang } from "@/lib/lang-context";
import { demoOf } from "@/lib/exercise-demo";
import { FILM_CREDITS, filmOf } from "@/lib/exercise-films";
import { LOAD_MAX, loadToKg, weightUnit } from "@/lib/units";
import { IS_CAMERA_ON } from "@/lib/form-coach/camera";
import type { ExerciseGroupId } from "@/lib/exercise-library";
import { InlineAlert } from "@/components/InlineAlert";
import { DemoVideo } from "@/components/library/DemoVideo";
import { FilmPlayer } from "@/components/library/FilmPlayer";
import { ExerciseGuide, useExerciseGuide } from "@/components/library/ExerciseGuide";
import { MotionDialog } from "@/components/ui/MotionDialog";
import { useScrollFocusedInputIntoView } from "@/hooks/useScrollFocusedInputIntoView";

// The camera code is only downloaded by people who open it.
const FormCheckDialog = dynamic(
  () => import("@/components/form-coach/FormCheckDialog").then((module) => module.FormCheckDialog),
  { ssr: false },
);

type Place = "gym" | "home";

type Props = {
  exerciseKey: string;
  groupId: ExerciseGroupId;
  place: Place;
  onClose: () => void;
};

export function ExerciseDetailSheet({
  exerciseKey,
  groupId,
  place,
  onClose,
}: Props) {
  const { t, lang, unit } = useLang();
  useScrollFocusedInputIntoView();
  const router = useRouter();
  const guide = useExerciseGuide(exerciseKey);
  const demo = demoOf(exerciseKey);
  const film = filmOf(exerciseKey, lang);
  const [isDemoFull, setIsDemoFull] = useState(false);
  const [checking, setChecking] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sets, setSets] = useState("3");
  const [reps, setReps] = useState("8");
  /** In the unit the member reads; saved in kilograms. */
  const [load, setLoad] = useState("0");

  const name = t(exerciseKey as "library.ex.home.wide_grip_pushups");
  const muscle = t(`exercise.${groupId}` as "exercise.chest");
  const placeLabel = t(`library.${place}` as "library.gym");

  const handleDidThis = async () => {
    if (done || saving) return;
    if (!confirming) {
      setConfirming(true);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await apiPost("/api/analytics/workout-log", {
        exerciseKey,
        sets: Number(sets) || 1,
        reps: Number(reps) || 0,
        loadKg: Math.min(500, loadToKg(Number(load) || 0, unit)),
      });
      notifyAnalyticsUpdated();
      setDone(true);
      setConfirming(false);
    } catch {
      setError(t("library.did_this.error"));
    } finally {
      setSaving(false);
    }
  };

  const handleAskAlex = () => {
    setAlexDraft(
      t("library.alex_draft", {
        name,
        muscle,
        place: placeLabel,
      }),
    );
    router.push("/chat/alex");
  };

  // K-070: MotionDialog portals to <body> (the inline overlay opened off-screen
  // under the list's transformed entry animation) and handles ESC, backdrop,
  // focus trap and the Android back button.
  const footer = (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        data-keyboard-cta
        disabled={saving || done}
        onClick={() => void handleDidThis()}
        className="ink-button ink-button--primary w-full disabled:opacity-50"
      >
        {done
          ? t("library.did_this.done")
          : confirming
            ? t("library.did_this.confirm")
            : t("library.did_this")}
      </button>
      <button
        type="button"
        onClick={handleAskAlex}
        className="ink-button w-full"
      >
        {t("library.ask_alex")}
      </button>
    </div>
  );

  return (
    <>
    <MotionDialog
      open
      onClose={onClose}
      labelledBy="exercise-detail-title"
      variant="sheet"
      className="z-[70]"
      panelClassName="an-sheet lb-sheet w-full max-w-sm sm:rounded-[18px]"
      footer={<div className="lb-sheet__foot">{footer}</div>}
    >
        {demo ? (
          <button type="button" className="lb-demo" aria-label={name} aria-haspopup="dialog" onClick={() => setIsDemoFull(true)}>
            {film ? (
              <>
                <Image className="lb-demo__film" src={film.poster} alt="" width={540} height={960} unoptimized />
                <Play className="lb-demo__play" aria-hidden />
              </>
            ) : (
              <>
                <DemoVideo exerciseKey={exerciseKey} />
                <Maximize2 aria-hidden />
              </>
            )}
          </button>
        ) : null}
        <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="ink-meta flex items-center gap-1.5">
              <span className="ink-dot" data-coach="alex" aria-hidden />
              {placeLabel} · {muscle}
            </p>
            <h2
              id="exercise-detail-title"
              className="ink-title lb-sheet__title mt-1.5"
            >
              {name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="touch-44 ink-label min-h-11 hover:text-[var(--fg-1)]"
          >
            {t("common.cancel")}
          </button>
        </div>

        {guide === false && !demo ? (
          <p className="ink-label mt-4">
            {t("library.no_video")}
          </p>
        ) : null}
        <dl className="lb-facts">
          <div className="lb-fact">
            <dt className="ink-meta">{t("library.detail.muscle")}</dt>
            <dd className="ink-heading mt-0.5">{muscle}</dd>
          </div>
          <div className="lb-fact">
            <dt className="ink-meta">{t("library.detail.place")}</dt>
            <dd className="ink-heading mt-0.5">{placeLabel}</dd>
          </div>
        </dl>
        <div className="lb-dose">
          <label className="lb-field">
            {t("workout.sets_label")}
            <input
              type="number"
              min={1}
              max={8}
              inputMode="numeric"
              value={sets}
              onChange={(event) => setSets(event.target.value)}
              className="lb-input lb-input--figure"
            />
          </label>
          <label className="lb-field">
            {t("workout.reps_label")}
            <input
              type="number"
              min={0}
              max={50}
              inputMode="numeric"
              value={reps}
              onChange={(event) => setReps(event.target.value)}
              className="lb-input lb-input--figure"
            />
          </label>
          <label className="lb-field">
            {unit === "imperial" ? weightUnit(unit) : t("workout.load_label")}
            <input
              type="number"
              min={0}
              max={LOAD_MAX[unit]}
              inputMode="decimal"
              value={load}
              onChange={(event) => setLoad(event.target.value)}
              className="lb-input lb-input--figure"
            />
          </label>
        </div>

        {error ? (
          <InlineAlert className="mt-3" variant="error" message={error} />
        ) : null}

        {guide ? (
          <>
            {guide.instruction.level === "timer" || IS_CAMERA_ON ? (
              <button type="button" className="ink-button lb-formcheck" lang={guide.lang} onClick={() => setChecking(true)}>
                {guide.instruction.level === "timer" ? guide.text.ui.timer_start : guide.text.ui.cam_start}
              </button>
            ) : null}
            <ExerciseGuide guide={guide} />
          </>
        ) : null}
        {film ? <p className="lb-credits" lang="en">{FILM_CREDITS}</p> : null}
        </div>
    </MotionDialog>
    <MotionDialog
      open={isDemoFull}
      onClose={() => setIsDemoFull(false)}
      labelledBy="exercise-demo-title"
      fullBleed
      className="z-[75]"
      panelClassName="lb-demo-full"
    >
      {film ? <FilmPlayer film={film} exerciseKey={exerciseKey} label={name} /> : <DemoVideo exerciseKey={exerciseKey} label={name} />}
      <h2 id="exercise-demo-title" className="ink-title">{name}</h2>
      <button type="button" className="ink-icon-button touch-44" aria-label={t("common.close")} onClick={() => setIsDemoFull(false)}>
        <X size={20} aria-hidden />
      </button>
    </MotionDialog>
    {/* Beside the sheet: touches inside the camera screen must not drag the sheet. */}
    {guide && checking ? (
      <FormCheckDialog
        guide={guide}
        name={name}
        targetReps={Math.min(50, Math.max(0, Math.floor(Number(reps)) || 0))}
        onClose={() => setChecking(false)}
        onUseReps={(counted) => {
          setReps(String(Math.min(50, counted)));
          setChecking(false);
        }}
      />
    ) : null}
    </>
  );
}
