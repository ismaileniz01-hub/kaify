"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { createSetAnalyser, type LiveState, type SetAnalyser } from "@/lib/form-coach/analyser";
import type { Instruction } from "@/lib/form-coach/instruction";
import { learnFrom, readModelChoice, saveModelChoice, type ModelChoice } from "@/lib/form-coach/model-choice";
import { loadPoseReader, type PoseReader } from "@/lib/form-coach/pose";
import { SIGNALS } from "@/lib/form-coach/signals";
import type { SetResult } from "@/lib/form-coach/types";
import { createPainter } from "./paint-body";

export type CameraError = "no_permission" | "no_camera" | "load_failed";
export type CameraState = LiveState & { tooDark: boolean };
export type CameraStage = "idle" | "loading" | "live";

/** About 20 pictures per second are enough for strength training and save battery. */
const FRAME_MS = 48;
/** A phone that reads a picture this fast gets about 30 per second: smoother lines, better timing. */
const QUICK_MS = 20;
const QUICK_FRAME_MS = 32;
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
  onResult: (result: SetResult) => void,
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
  const reader = useRef<PoseReader | null>(null);
  /** What the loaded reader was asked for. */
  const loadedFor = useRef("");
  const analyser = useRef<SetAnalyser | null>(null);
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
      const learned = learnFrom(reader.current, model);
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
    if (current) deliver.current(current.finish());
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
      try {
        const needs = {
          outline: instruction.signals.some((signal) => SIGNALS[signal].kind === "back"),
          lying: instruction.lying,
        };
        const wanted = JSON.stringify([isExact, needs]);
        if (reader.current && loadedFor.current !== wanted) {
          reader.current.close();
          reader.current = null;
        }
        if (!reader.current) {
          const loaded = await loadPoseReader(isExact, needs);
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

      try {
        // The first picture takes seconds while the graphics chip gets ready.
        reader.current.read(element, performance.now());
      } catch {
        fail("load_failed");
        return;
      }
      analyser.current = createSetAnalyser(instruction, plannedReps);
      const isDark = createLightMeter();
      const paint = createPainter();
      let shown = "";
      let lastFrame = 0;
      let lastLight = -Infinity;
      let tooDark = false;
      setStage("live");

      const tick = () => {
        if (session.current !== mine || !analyser.current || !reader.current) return;
        loop.current = requestAnimationFrame(tick);
        const now = performance.now();
        const frameMs = (reader.current.pace() ?? Infinity) <= QUICK_MS ? QUICK_FRAME_MS : FRAME_MS;
        if (now - lastFrame < frameMs || element.readyState < 2 || !element.videoWidth) return;
        lastFrame = now;
        if (now - lastLight > 1_000) {
          lastLight = now;
          tooDark = isDark(element);
        }
        let state: LiveState;
        try {
          state = analyser.current.push(reader.current.read(element, now), now);
          if (overlay.current) paint(overlay.current, element, analyser.current.pose(), state.lines, camera === "user");
        } catch {
          fail("load_failed");
          return;
        }
        const next = { ...state, tooDark };
        const key = JSON.stringify(next);
        if (key !== shown) {
          shown = key;
          setLive(next);
        }
        if (state.phase === "ended") finish();
      };
      loop.current = requestAnimationFrame(tick);
    },
    [finish, instruction, isExact, overlay, plannedReps, release, video],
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

  const canBeExact = model === "fast" || isExact;
  return { stage, error, live, facing, start, finish, canBeExact, isExact, chooseExact };
}
