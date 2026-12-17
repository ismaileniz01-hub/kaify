"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { createSetAnalyser, type LiveState, type SetAnalyser } from "@/lib/form-coach/analyser";
import type { Spot } from "@/lib/form-coach/focus";
import { createGlide } from "@/lib/form-coach/glide";
import type { Instruction } from "@/lib/form-coach/instruction";
import {
  isTooSlow, learnFrom, readModelChoice, saveModelChoice, wishOf, type ModelChoice,
} from "@/lib/form-coach/model-choice";
import { loadPoseSource, type PoseSource } from "@/lib/form-coach/pose-source";
import type { Reading } from "@/lib/form-coach/pose-reader";
import { SIGNALS } from "@/lib/form-coach/signals";
import { START_POSES } from "@/lib/form-coach/start-poses";
import type { Take } from "@/lib/form-coach/takes";
import type { SetResult } from "@/lib/form-coach/types";
import { createPainter } from "./paint-body";

export type CameraError = "no_permission" | "no_camera" | "load_failed";
export type CameraState = LiveState & { tooDark: boolean; /** Others are in the picture too. */ isCrowded: boolean };
export type CameraStage = "idle" | "loading" | "live";

/** About 20 pictures per second are enough for strength training and save battery. */
const FRAME_MS = 48;
/** A phone that reads a picture this fast gets about 30 per second: smoother lines, better timing. */
const QUICK_MS = 20;
const QUICK_FRAME_MS = 32;
/** The phone rests for this share of the reading time, so that it does not get hot and slow. */
const REST = 1.35;
/** Some browsers do not say when a new picture has come. After this long it is a new one. */
const SAME_PICTURE_MS = 120;
/** A set in which nothing was counted for this long may follow the wrong person. */
const IDLE_MS = 7_000;
const MOST_DOUBTS = 3;
const DARK = 38;
function createLightMeter() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 16;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  return (video: HTMLVideoElement): boolean => {
    if (!context) return false;
    context.drawImage(video, 0, 0, 16, 16);
    const { data } = context.getImageData(0, 0, 16, 16);
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += 0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2];
    return sum / 256 < DARK;
  };
}

/**
 * Camera, pose model and analysis of one set. Pictures are read from the video
 * element, measured and forgotten: nothing is stored or sent.
 */
export function useFormCamera(
  instruction: Instruction,
  video: RefObject<HTMLVideoElement | null>,
  overlay: RefObject<HTMLCanvasElement | null>,
  onResult: (result: SetResult, takes: Take[]) => void,
  /** Planned reps of the set, 0 when unknown. The set ends by itself soon after them. */
  plannedReps: number,
) {
  const [stage, setStage] = useState<CameraStage>("idle");
  const [error, setError] = useState<CameraError | null>(null);
  const [live, setLive] = useState<CameraState | null>(null);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [model, setModel] = useState<ModelChoice | null>(null);
  useEffect(() => setModel(readModelChoice()), []);
  const isExact = model === "exact";
  const wish = wishOf(model);
  const reader = useRef<PoseSource | null>(null);
  const pace = useRef<number | null>(null);
  /** What the loaded reader was asked for. */
  const loadedFor = useRef("");
  const analyser = useRef<SetAnalyser | null>(null);
  const counted = useRef(0);
  const doubts = useRef(0);
  const stream = useRef<MediaStream | null>(null);
  const loop = useRef(0);
  const wakeLock = useRef<WakeLockSentinel | null>(null);
  /** Raised on every start and stop, so a slow start cannot revive a closed camera. */
  const session = useRef(0);
  const deliver = useRef(onResult);
  useEffect(() => {
    deliver.current = onResult;
  });

  const release = useCallback(() => {
    session.current += 1;
    cancelAnimationFrame(loop.current);
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    void wakeLock.current?.release().catch(() => undefined);
    wakeLock.current = null;
  }, []);

  const chooseExact = useCallback((on: boolean) => {
    const choice = on ? "exact" : "fast";
    saveModelChoice(choice);
    setModel(choice);
  }, []);

  const finish = useCallback(() => {
    if (reader.current) {
      const learned = learnFrom(reader.current.size, pace.current, model);
      if (learned && learned !== model) {
        saveModelChoice(learned);
        setModel(learned);
      }
    }
    const current = analyser.current;
    analyser.current = null;
    release();
    setStage("idle");
    setLive(null);
    if (current) {
      const result = current.finish();
      deliver.current(result, current.takes());
    }
  }, [model, release]);

  const start = useCallback(
    async (camera: "user" | "environment") => {
      release();
      const mine = session.current;
      setFacing(camera);
      setError(null);
      setLive(null);
      setStage("loading");
      const fail = (reason: CameraError) => {
        if (session.current !== mine) return;
        release();
        setStage("idle");
        setError(reason);
      };

      let opened: MediaStream;
      try {
        opened = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: camera, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
        });
      } catch (cause) {
        const denied = cause instanceof DOMException && (cause.name === "NotAllowedError" || cause.name === "SecurityError");
        fail(denied ? "no_permission" : "no_camera");
        return;
      }
      const element = video.current;
      if (session.current !== mine || !element) {
        opened.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = opened;
      opened.getVideoTracks()[0]?.addEventListener("ended", () => {
        if (session.current === mine) finish();
      });

      try {
        element.srcObject = opened;
        await element.play();
      } catch {
        fail("no_camera");
        return;
      }
      const needs = {
        outline: instruction.signals.some((signal) => SIGNALS[signal].kind === "back"),
        lying: instruction.lying,
      };
      try {
        const wanted = JSON.stringify([wish, needs]);
        if (reader.current && loadedFor.current !== wanted) {
          reader.current.close();
          reader.current = null;
        }
        if (!reader.current) {
          // Reads one picture: the first one takes seconds while the graphics chip gets ready.
          const loaded = await loadPoseSource(wish, needs, element);
          if (session.current !== mine) {
            loaded.close();
            return;
          }
          reader.current = loaded;
          loadedFor.current = wanted;
        }
      } catch {
        fail("load_failed");
        return;
      }
      if (session.current !== mine) return;
      wakeLock.current = (await navigator.wakeLock?.request("screen").catch(() => null)) ?? null;
      if (session.current !== mine) {
        void wakeLock.current?.release().catch(() => undefined);
        return;
      }

      pace.current = null;
      counted.current = 0;
      doubts.current = 0;
      reader.current.reset(START_POSES[instruction.key] ?? null);
      analyser.current = createSetAnalyser(instruction, plannedReps);
      const isDark = createLightMeter();
      const paint = createPainter();
      const glide = createGlide();
      const isCalm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let shown = "";
      let lastRead = -Infinity;
      let lastPicture = -1;
      let lastLight = -Infinity;
      let tooDark = false;
      let isBusy = false;
      let state: LiveState | null = null;
      let reading: Reading | null = null;
      setStage("live");

      /** This phone is too slow for the normal model, so the small one takes over before the set begins. */
      const goLight = async () => {
        saveModelChoice("light");
        const light = await loadPoseSource("light", needs, element);
        if (session.current !== mine || state?.phase !== "waiting") {
          light.close();
          return;
        }
        light.reset(START_POSES[instruction.key] ?? null);
        reader.current?.close();
        reader.current = light;
        loadedFor.current = JSON.stringify(["light", needs]);
        pace.current = null;
        isBusy = false;
      };
      let isGoingLight = false;
      let runningSince = 0;

      const use = (next: Reading, t: number) => {
        if (!analyser.current) return;
        reading = next;
        pace.current = next.pace;
        const before = state?.phase;
        state = analyser.current.push(next.frame, t, next.fits);
        glide.push(analyser.current.pose()?.points ?? null, t);
        if (state.phase === "running" && before !== "running") {
          reader.current?.lock();
          runningSince = t;
        }
        counted.current = state.reps;
        // The one who was chosen only stands there, and others are in the picture: look again who trains here.
        const isIdle = state.phase === "running" && state.reps === 0 && instruction.mode === "reps" && t - runningSince > IDLE_MS;
        if (isIdle && next.people > 1 && doubts.current < MOST_DOUBTS) {
          doubts.current += 1;
          reader.current?.doubt();
          analyser.current = createSetAnalyser(instruction, plannedReps);
        }
        if (!isGoingLight && state.phase === "waiting" && reader.current?.size === "full" && isTooSlow("full", next.pace)) {
          isGoingLight = true;
          goLight().catch(() => undefined);
        }
        const live = { ...state, tooDark, isCrowded: next.people > 1 };
        const key = JSON.stringify(live);
        if (key !== shown) {
          shown = key;
          setLive(live);
        }
        if (state.phase === "ended") finish();
      };

      const readNext = (now: number) => {
        const source = reader.current;
        if (isBusy || !source || element.readyState < 2 || !element.videoWidth) return;
        const usual = (pace.current ?? Infinity) <= QUICK_MS ? QUICK_FRAME_MS : FRAME_MS;
        if (now - lastRead < Math.max(usual, (pace.current ?? 0) * REST)) return;
        if (element.currentTime === lastPicture && now - lastRead < SAME_PICTURE_MS) return;
        lastPicture = element.currentTime;
        lastRead = now;
        if (now - lastLight > 1_000) {
          lastLight = now;
          tooDark = isDark(element);
        }
        isBusy = true;
        source.read(element, now).then(
          (next) => {
            if (session.current !== mine || reader.current !== source) return;
            isBusy = false;
            use(next, now);
          },
          () => {
            if (reader.current === source) fail("load_failed");
          },
        );
      };

      // Reading and drawing run apart: the body glides at the speed of the screen, however slow the model is.
      const tick = () => {
        if (session.current !== mine || !analyser.current) return;
        loop.current = requestAnimationFrame(tick);
        const now = performance.now();
        readNext(now);
        if (!overlay.current || !state) return;
        const pose = analyser.current?.pose() ?? null;
        paint(overlay.current, element, {
          points: glide.at(now),
          main: pose?.main ?? null,
          ready: pose?.ready ?? 0,
          isRunning: state.phase === "running",
          reps: state.reps,
          wrong: state.lines,
          soft: state.softLines,
          spotlight: reading && reading.people > 1 ? reading.spotlight : null,
          isMirrored: camera === "user",
          now,
          isCalm,
        });
      };
      loop.current = requestAnimationFrame(tick);
    },
    [finish, instruction, overlay, plannedReps, release, video, wish],
  );

  useEffect(() => {
    // The system stops the camera in the background; keep what was measured.
    const onHide = () => {
      if (document.hidden && stream.current) finish();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [finish]);

  useEffect(
    () => () => {
      release();
      reader.current?.close();
      reader.current = null;
    },
    [release],
  );

  /** A tap on the picture: this is me. Places are 0-1 from the top left of the picture as the camera took it. */
  const pick = useCallback(
    (spot: Spot) => {
      if (!analyser.current || counted.current > 0) return;
      reader.current?.pick(spot);
      // They said who they are: that is not doubted.
      doubts.current = MOST_DOUBTS;
      analyser.current = createSetAnalyser(instruction, plannedReps);
    },
    [instruction, plannedReps],
  );

  const canBeExact = model === "fast" || isExact;
  return { stage, error, live, facing, start, finish, pick, canBeExact, isExact, chooseExact };
}
