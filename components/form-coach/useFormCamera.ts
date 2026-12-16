"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { NormalizedLandmark } from "@mediapipe/tasks-vision";
import { createSetAnalyser, type LiveState, type SetAnalyser } from "@/lib/form-coach/analyser";
import type { Line } from "@/lib/form-coach/body-lines";
import type { Instruction } from "@/lib/form-coach/instruction";
import { loadPoseReader, type PoseReader } from "@/lib/form-coach/pose";
import type { SetResult } from "@/lib/form-coach/types";

export type CameraError = "no_permission" | "no_camera" | "load_failed";
export type CameraState = LiveState & { tooDark: boolean };
export type CameraStage = "idle" | "loading" | "live";

/** About 20 pictures per second is enough for strength training and saves battery. */
const FRAME_MS = 48;
const DARK = 38;
const BONES: Line[] = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32],
];
const CALM = [94, 234, 212];
const WRONG = [255, 77, 79];

const keyOf = ([a, b]: Line) => (a < b ? `${a}-${b}` : `${b}-${a}`);

/** Draws the body. The wrong part fades to a thicker red line, so it is not told by colour alone. */
function createPainter() {
  const heat = new Map(BONES.map((line) => [keyOf(line), { line, value: 0 }]));
  return (canvas: HTMLCanvasElement, video: HTMLVideoElement, points: NormalizedLandmark[], wrong: Line[]) => {
    if (canvas.width !== video.videoWidth) canvas.width = video.videoWidth;
    if (canvas.height !== video.videoHeight) canvas.height = video.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.lineCap = "round";
    // Same thickness on the screen for wide and tall pictures.
    const pixel = Math.max(canvas.width / (canvas.clientWidth || canvas.width), canvas.height / (canvas.clientHeight || canvas.height));
    const red = new Set(wrong.map(keyOf));
    // Lines such as heel to toe appear only while they are wrong.
    for (const line of wrong) if (!heat.has(keyOf(line))) heat.set(keyOf(line), { line, value: 0 });
    const isBone = new Set(BONES.map(keyOf));
    for (const [key, entry] of [...heat].sort((a, b) => a[1].value - b[1].value)) {
      entry.value += ((red.has(key) ? 1 : 0) - entry.value) * 0.35;
      if (entry.value < 0.02) entry.value = 0;
      if (entry.value === 0 && !isBone.has(key)) continue;
      const [from, to] = [points[entry.line[0]], points[entry.line[1]]];
      if (!from || !to || from.visibility < 0.5 || to.visibility < 0.5) continue;
      context.lineWidth = pixel * (4 + 5 * entry.value);
      context.strokeStyle = `rgb(${CALM.map((c, i) => Math.round(c + (WRONG[i] - c) * entry.value)).join(" ")})`;
      context.beginPath();
      context.moveTo(from.x * canvas.width, from.y * canvas.height);
      context.lineTo(to.x * canvas.width, to.y * canvas.height);
      context.stroke();
    }
  };
}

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
) {
  const [stage, setStage] = useState<CameraStage>("idle");
  const [error, setError] = useState<CameraError | null>(null);
  const [live, setLive] = useState<CameraState | null>(null);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const reader = useRef<PoseReader | null>(null);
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

  const finish = useCallback(() => {
    const current = analyser.current;
    analyser.current = null;
    release();
    setStage("idle");
    setLive(null);
    if (current) deliver.current(current.finish());
  }, [release]);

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
        if (!reader.current) {
          const loaded = await loadPoseReader();
          if (session.current !== mine) {
            loaded.close();
            return;
          }
          reader.current = loaded;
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
      analyser.current = createSetAnalyser(instruction);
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
        if (now - lastFrame < FRAME_MS || element.readyState < 2 || !element.videoWidth) return;
        lastFrame = now;
        if (now - lastLight > 1_000) {
          lastLight = now;
          tooDark = isDark(element);
        }
        let state: LiveState;
        try {
          const { frame, drawable } = reader.current.read(element, now);
          state = analyser.current.push(frame, now);
          if (overlay.current) paint(overlay.current, element, drawable, state.lines);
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
    [finish, instruction, overlay, release, video],
  );

  useEffect(() => {
    // The system stops the camera in the background; keep what was measured.
    const onHide = () => {
      if (document.hidden && stream.current) finish();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      release();
      reader.current?.close();
      reader.current = null;
    };
  }, [finish, release]);

  return { stage, error, live, facing, start, finish };
}
