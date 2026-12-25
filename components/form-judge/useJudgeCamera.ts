"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { createPainter } from "@/components/form-coach/paint-body";
import type { Known, Spot } from "@/lib/form-coach/focus";
import type { Frame } from "@/lib/form-coach/frame";
import { createGlide } from "@/lib/form-coach/glide";
import { readModelChoice, wishOf } from "@/lib/form-coach/model-choice";
import { loadPoseSource, type PoseSource } from "@/lib/form-coach/pose-source";
import { START_POSES } from "@/lib/form-coach/start-poses";
import type { Model, Verdict } from "@/lib/form-judge/judge";
import { linesFor } from "@/lib/form-judge/lines";
import type { MoveId } from "@/lib/form-judge/moves";
import { createRecorder, type Recording } from "@/lib/form-judge/recording";
import { createSession, type Session, type SessionState } from "@/lib/form-judge/session";

export type CameraError = "no_permission" | "no_camera" | "load_failed";
/** What the screen needs of the moment. The path of a rep changes with every picture and is drawn, not rendered. */
export type Live = Pick<SessionState, "phase" | "placement" | "last" | "told" | "isLost"> & { reps: number; good: number };

const FRAME_MS = 40;
/** The phone rests for this share of the reading time, so that it does not get hot and slow. */
const REST = 1.3;
const SAME_PICTURE_MS = 120;
/** The part that was wrong glows this long after the rep. */
const GLOW_MS = 1_900;
const START: Record<MoveId, string> = {
  squat: "gym.barbell_squat", curl: "gym.barbell_curl", press: "gym.dumbbell_shoulder_press", pushup: "home.push_ups",
  rdl: "gym.romanian_deadlift", lunge: "gym.lunge", row: "gym.bent_over_row", raise: "gym.lateral_raise", lat: "gym.lat_pulldown",
  bench: "gym.bench_press", bridge: "home.glute_bridges", thrust: "gym.hip_thrust", pullup: "gym.pull_up", pushdown: "gym.triceps_pushdown",
  deadlift: "gym.deadlift", frontraise: "home.front_raise", upright: "gym.upright_row", situp: "gym.decline_sit_up",
  ohext: "gym.overhead_triceps_extension", legraise: "home.leg_raises", hangraise: "gym.hanging_leg_raise", sidelunge: "home.side_lunges",
  fly: "gym.cable_chest_fly", legext: "gym.leg_extension", legcurl: "gym.leg_curl", legpress: "gym.leg_press",
  abduct: "gym.hip_abduction_machine", seatrow: "gym.seated_cable_row", invrow: "home.inverted_rows", chestpress: "gym.chest_press_machine",
  dips: "home.triceps_dips", trikick: "gym.dumbbell_kickbacks", skull: "gym.skull_crusher", reardelt: "gym.rear_delt_fly", preacher: "gym.preacher_curl",
};

export type Finished = { reps: Verdict[]; side: SessionState["side"]; recording: Recording };

/** Camera, pose model and judge of one set. Pictures are read, measured and forgotten: nothing is stored or sent. */
export function useJudgeCamera(
  video: RefObject<HTMLVideoElement | null>,
  overlay: RefObject<HTMLCanvasElement | null>,
  /** Moves the range bar without rendering: 0 at the start of a rep, 1 at its turn. */
  bar: RefObject<HTMLElement | null>,
  onFinish: (set: Finished) => void,
) {
  const [stage, setStage] = useState<"idle" | "loading" | "live">("idle");
  const [error, setError] = useState<CameraError | null>(null);
  const [live, setLive] = useState<Live | null>(null);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const reader = useRef<PoseSource | null>(null);
  const known = useRef<Known | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const wakeLock = useRef<WakeLockSentinel | null>(null);
  const loop = useRef(0);
  /** Raised on every start and stop, so a slow start cannot revive a closed camera. */
  const run = useRef(0);
  const current = useRef<{ session: Session; recorder: ReturnType<typeof createRecorder>; side: SessionState["side"] } | null>(null);
  const deliver = useRef(onFinish);
  useEffect(() => {
    deliver.current = onFinish;
  });

  const release = useCallback(() => {
    run.current += 1;
    cancelAnimationFrame(loop.current);
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    void wakeLock.current?.release().catch(() => undefined);
    wakeLock.current = null;
  }, []);

  const finish = useCallback(() => {
    const set = current.current;
    current.current = null;
    release();
    setStage("idle");
    setLive(null);
    if (set) {
      const reps = set.session.finish();
      deliver.current({ reps, side: set.side, recording: set.recorder.finish(reps, set.session.refused()) });
    }
  }, [release]);

  const start = useCallback(
    async (model: Model, camera: "user" | "environment") => {
      release();
      const mine = run.current;
      const isOld = () => run.current !== mine;
      setFacing(camera);
      setError(null);
      setLive(null);
      setStage("loading");
      const fail = (reason: CameraError) => {
        if (isOld()) return;
        current.current = null;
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
      if (isOld() || !element) {
        opened.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = opened;
      opened.getVideoTracks()[0]?.addEventListener("ended", () => {
        if (!isOld()) finish();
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
          const loaded = await loadPoseSource(wishOf(readModelChoice()), { outline: false, lying: false }, element);
          if (isOld()) {
            loaded.close();
            return;
          }
          reader.current = loaded;
        }
      } catch {
        fail("load_failed");
        return;
      }
      if (isOld()) return;
      wakeLock.current = (await navigator.wakeLock?.request("screen").catch(() => null)) ?? null;
      if (isOld()) {
        void wakeLock.current?.release().catch(() => undefined);
        return;
      }

      const source = reader.current;
      source.reset(START_POSES[START[model.move]] ?? null, known.current);
      const set = { session: createSession(model), recorder: createRecorder(model.move), side: null as SessionState["side"] };
      current.current = set;
      const paint = createPainter();
      const glide = createGlide();
      const isCalm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let state: SessionState | null = null;
      let isSure = false;
      let spotlight: Awaited<ReturnType<PoseSource["read"]>>["spotlight"] = null;
      let pace = 0;
      let lastRead = -Infinity;
      let lastPicture = -1;
      let isBusy = false;
      let shown = "";
      setStage("live");

      const use = (frame: Frame | null, t: number) => {
        const before = state;
        const aspect = element.videoWidth / element.videoHeight;
        state = set.session.push(frame, t, aspect);
        set.side = state.side;
        set.recorder.push(frame, t, aspect);
        glide.push(frame && (set.session.pose()?.points ?? null), t);
        if (state.phase === "running" && before?.phase !== "running") source.lock();
        // Whoever does a rep is the person who trains here.
        if (state.reps.length > (before?.reps.length ?? 0)) source.confirm();
        const good = state.reps.filter(({ kind }) => kind === "good").length;
        const { phase, placement, last, told, isLost } = state;
        const key = [phase, placement, told, isLost, state.reps.length].join();
        if (key !== shown) {
          shown = key;
          setLive({ phase, placement, last, told, isLost, reps: state.reps.length, good });
        }
        if (phase === "ended") finish();
      };

      const readNext = (now: number) => {
        if (isBusy || element.readyState < 2 || !element.videoWidth) return;
        if (now - lastRead < Math.max(FRAME_MS, pace * REST)) return;
        if (element.currentTime === lastPicture && now - lastRead < SAME_PICTURE_MS) return;
        lastPicture = element.currentTime;
        lastRead = now;
        isBusy = true;
        source.read(element, now).then(
          (next) => {
            if (isOld()) return;
            isBusy = false;
            pace = next.pace ?? 0;
            isSure = next.isSure;
            spotlight = next.people > 1 ? next.spotlight : null;
            if (next.known) known.current = next.known;
            use(next.frame, now);
          },
          () => fail("load_failed"),
        );
      };

      const tick = () => {
        if (isOld()) return;
        loop.current = requestAnimationFrame(tick);
        const now = performance.now();
        readNext(now);
        if (!overlay.current || !state) return;
        const share = Math.min(1.15, Math.max(0, state.progress));
        bar.current?.style.setProperty("--reach", share.toFixed(3));
        const { last } = state;
        const told = last?.faults[0] ?? last?.small;
        const isGlowing = last && told && now - last.t < GLOW_MS;
        paint(overlay.current, element, {
          points: glide.at(now),
          main: null,
          ready: state.phase === "placing" ? state.ready : 0,
          isRunning: state.phase === "running",
          isSure,
          reps: state.reps.filter(({ kind }) => kind === "good").length,
          wrong: [],
          soft: isGlowing ? linesFor(model.move, told, last.limb) : [],
          spotlight,
          isMirrored: camera === "user",
          now,
          isCalm,
        });
      };
      loop.current = requestAnimationFrame(tick);
    },
    [bar, finish, overlay, release, video],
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
  const pick = useCallback((spot: Spot) => reader.current?.pick(spot, false), []);

  return { stage, error, live, facing, start, finish, pick };
}
