"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { createSetAnalyser, type LiveState, type SetAnalyser } from "@/lib/form-coach/analyser";
import type { Known, Spot } from "@/lib/form-coach/focus";
import type { Frame } from "@/lib/form-coach/frame";
import { createGlue } from "@/lib/form-coach/glue";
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
import { createFilmStrip, showCamera, type FilmStrip } from "./film-strip";
import { createPainter } from "./paint-body";

export type CameraError = "no_permission" | "no_camera" | "load_failed";
export type CameraState = LiveState & { tooDark: boolean; /** Others are in the picture too. */ isCrowded: boolean; /** It is sure who trains here: only this person is followed. */ isSure: boolean };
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
const IDLE_MS = 5_500;
const MOST_DOUBTS = 3;
/** Held this long, it is no accident. */
const HELD_S = 4;
const DARK = 38;
/** Found again this many trunk lengths from where they were, it is the same person. */
const SAME_PLACE = 0.6;

type Place = { x: number; y: number; trunk: number };

/** Middle of the hips and length of the trunk in a picture. */
function placeOf({ points }: Frame): Place {
  const half = (a: number, b: number) => ({ x: (points[a].x + points[b].x) / 2, y: (points[a].y + points[b].y) / 2 });
  const [hips, shoulders] = [half(23, 24), half(11, 12)];
  return { ...hips, trunk: Math.hypot(hips.x - shoulders.x, hips.y - shoulders.y) };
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
  onResult: (result: SetResult, takes: Take[]) => void,
  /** Planned reps of the set, 0 when unknown. The set ends by itself soon after them. */
  plannedReps: number,
  /** Who trains here, kept from set to set by whoever shows the workout. */
  person: RefObject<Known | null>,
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
  /** Where the followed person is in the last picture, null when they were not found. */
  const place = useRef<Place | null>(null);
  /** Everybody is compared again since `t`: was it the same person at `from`? Then the set simply goes on. */
  const search = useRef<{ from: Place; t: number } | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const loop = useRef(0);
  const film = useRef<FilmStrip | null>(null);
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
    film.current?.clear();
    film.current = null;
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
      const preview = () => {
        if (session.current !== mine) return;
        showCamera(overlay.current, element);
        loop.current = requestAnimationFrame(preview);
      };
      preview();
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
      reader.current.reset(START_POSES[instruction.key] ?? null, person.current);
      analyser.current = createSetAnalyser(instruction, plannedReps);
      const isDark = createLightMeter();
      const paint = createPainter();
      const strip = (film.current = createFilmStrip());
      const glue = createGlue();
      const isCalm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let shown = "";
      let lastRead = -Infinity;
      let lastPicture = -1;
      let lastTaken = -Infinity;
      let lastLight = -Infinity;
      let tooDark = false;
      let isBusy = false;
      let state: LiveState | null = null;
      let reading: Reading | null = null;
      cancelAnimationFrame(loop.current);
      setStage("live");

      /** This phone is too slow for the normal model, so the small one takes over before the set begins. */
      const goLight = async () => {
        saveModelChoice("light");
        const light = await loadPoseSource("light", needs, element);
        if (session.current !== mine || state?.phase !== "waiting") {
          light.close();
          return;
        }
        light.reset(START_POSES[instruction.key] ?? null, person.current);
        reader.current?.close();
        reader.current = light;
        loadedFor.current = JSON.stringify(["light", needs]);
        pace.current = null;
        isBusy = false;
      };
      let isGoingLight = false;
      let confirmed = 0;
      let runningSince = 0;
      search.current = place.current = null;

      const use = (next: Reading, t: number) => {
        if (!analyser.current) return;
        reading = next;
        pace.current = next.pace;
        const before = state?.phase;
        const at = next.frame && placeOf(next.frame);
        // A picture that was read before the search began says nothing about it.
        if (search.current && at && t > search.current.t) {
          const { from } = search.current;
          const isSame = Math.hypot(at.x - from.x, at.y - from.y) < SAME_PLACE * Math.max(at.trunk, from.trunk);
          search.current = null;
          // Only somebody else begins a new set; whoever just took their time goes on.
          if (!isSame) analyser.current = createSetAnalyser(instruction, plannedReps);
          else if (before === "running") reader.current?.lock();
        }
        state = analyser.current.push(next.frame, t, next.fits);
        glue.push(next.frame, t, performance.now());
        if (state.phase === "running" && before !== "running") {
          reader.current?.lock();
          runningSince = t;
        }
        // Whoever did a rep, or held the position for a while, is the person.
        // Said again with every rep: after a tap that found nobody, somebody else may be followed.
        const did = instruction.mode === "reps" ? state.reps : Math.floor(state.seconds / HELD_S);
        if (state.phase === "running" && did > confirmed) reader.current?.confirm();
        confirmed = did;
        if (next.known) person.current = next.known;
        place.current = at;
        counted.current = state.reps;
        // The one who was chosen only stands there, and others are in the picture: look again who trains here.
        const isIdle = state.phase === "running" && state.reps === 0 && instruction.mode === "reps" && t - runningSince > IDLE_MS;
        if (isIdle && at && next.people > 1 && doubts.current < MOST_DOUBTS) {
          doubts.current += 1;
          runningSince = t;
          search.current = { from: at, t };
          reader.current?.doubt();
        }
        if (!isGoingLight && state.phase === "waiting" && reader.current?.size === "full" && isTooSlow("full", next.pace)) {
          isGoingLight = true;
          goLight().catch(() => undefined);
        }
        const live = { ...state, tooDark, isCrowded: next.people > 1, isSure: next.isSure };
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
        const picture = strip.at(now);
        if (!picture || picture.t <= lastRead || now - lastRead < Math.max(usual, (pace.current ?? 0) * REST)) return;
        const { sheet, t } = picture;
        lastRead = t;
        if (now - lastLight > 1_000) {
          lastLight = now;
          tooDark = isDark(element);
        }
        isBusy = true;
        source.read(sheet, t).then(
          (next) => {
            if (session.current !== mine || reader.current !== source) return;
            isBusy = false;
            use(next, t);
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
        if (element.currentTime !== lastPicture || now - lastTaken > SAME_PICTURE_MS) {
          lastPicture = element.currentTime;
          lastTaken = now;
          strip.push(element, now);
        }
        readNext(now);
        const picture = strip.at(glue.time(now));
        if (!overlay.current || !picture) return;
        if (!state) {
          showCamera(overlay.current, element);
          return;
        }
        const pose = analyser.current?.pose() ?? null;
        paint(overlay.current, element, {
          picture: picture.sheet,
          points: glue.at(picture.t),
          main: pose?.main ?? null,
          ready: pose?.ready ?? 0,
          isRunning: state.phase === "running",
          isSure: reading?.isSure ?? false,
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
    [finish, instruction, overlay, person, plannedReps, release, video, wish],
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
      if (!analyser.current) return;
      const from = place.current ?? search.current?.from;
      const wasLost = from === undefined && counted.current > 0;
      reader.current?.pick(spot, wasLost);
      // They said who they are: that is not doubted.
      doubts.current = MOST_DOUBTS;
      // Lost and found again, or a touch on the one who is followed anyway: the set goes on. Otherwise the reps so far
      // were somebody else's.
      search.current = from ? { from, t: performance.now() } : null;
      if (!from && !wasLost) analyser.current = createSetAnalyser(instruction, plannedReps);
    },
    [instruction, plannedReps],
  );

  const canBeExact = model === "fast" || isExact;
  return { stage, error, live, facing, start, finish, pick, canBeExact, isExact, chooseExact };
}
