import type { PoseLandmarker } from "@mediapipe/tasks-vision";
import { toFrame, type Frame } from "./frame";
import { readOutline } from "./outline";
import { createTurner, drawTurned, turnBack, turnBackInSpace } from "./upright";

/**
 * Keep equal to the exact version in package.json. Versions from 1.0.0 on send
 * usage logs to Google; 0.10.35 is the last one that contacts nobody.
 */
export const MEDIAPIPE_VERSION = "0.10.35";
const WASM_PATH = `/mediapipe/${MEDIAPIPE_VERSION}`;

/** 6, 9 and 31 MB. The larger the model, the steadier its points, above all on knees and feet. */
export type ModelSize = "lite" | "full" | "heavy";
export const modelPath = (size: ModelSize) => `/mediapipe/models/pose_landmarker_${size}.task`;

export type PoseReader = {
  /** The model in use. It can be smaller than the one asked for. */
  size: ModelSize;
  /** Body points of the person in the picture, or null. */
  read(video: HTMLVideoElement, t: number): Frame | null;
  /** Typical milliseconds per picture, or null before enough pictures were read. */
  pace(): number | null;
  close(): void;
};

/** What an exercise needs besides the body points. Both cost time, so they are off unless needed. */
export type PoseNeeds = {
  /** The edge of the back. */
  outline: boolean;
  /** The person lies on a bench. */
  lying: boolean;
};

const PACE_OF = 30;
/** The model looks at 256 x 256 pixels around the person; more than this only slows down the outline. */
const LONGEST = 640;
/** A back changes slowly. Reading its edge costs more than the body points do. */
const OUTLINE_MS = 90;
/** An outline older than this is not used any more. */
const OUTLINE_OLD_MS = 250;

/** Weak phones get the smaller model: fewer, less exact points are better than a slideshow. */
function isWeakDevice(): boolean {
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return (memory !== undefined && memory <= 3) || (navigator.hardwareConcurrency ?? 8) <= 4;
}

/** Downloads and starts the pose model. Everything runs on this device. */
export async function loadPoseReader(exact: boolean, needs: PoseNeeds): Promise<PoseReader> {
  const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
  const files = await FilesetResolver.forVisionTasks(WASM_PATH);
  const create = async (size: ModelSize, delegate: "GPU" | "CPU"): Promise<{ size: ModelSize; landmarker: PoseLandmarker }> => ({
    size,
    landmarker: await PoseLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: modelPath(size), delegate },
      runningMode: "VIDEO",
      numPoses: 1,
      outputSegmentationMasks: needs.outline,
      minPoseDetectionConfidence: 0.6,
      minPosePresenceConfidence: 0.6,
      minTrackingConfidence: 0.6,
    }),
  });

  const normal = () => create(isWeakDevice() ? "lite" : "full", "GPU");
  const { size, landmarker } = await (exact ? create("heavy", "GPU").catch(normal) : normal()).catch(() =>
    create("lite", "CPU"),
  );
  const canvas = needs.outline || needs.lying ? document.createElement("canvas") : null;
  const turner = needs.lying ? createTurner() : null;
  let outline: Frame["outline"] = null;
  let outlineAt = -Infinity;
  let last = 0;
  let took: number[] = [];
  return {
    size,
    read(video, t) {
      // The model refuses a time that does not move forward.
      last = Math.max(last + 1, t);
      const begun = performance.now();
      const turn = turner?.turn() ?? 0;
      if (canvas) drawTurned(canvas, video, video.videoWidth, video.videoHeight, turn, LONGEST);
      const { landmarks, worldLandmarks, segmentationMasks } = landmarker.detectForVideo(canvas ?? video, last);
      const points = landmarks[0] ?? null;
      const mask = segmentationMasks?.[0];
      if (mask && points && canvas && t - outlineAt >= OUTLINE_MS) {
        const body = { data: mask.getAsFloat32Array(), width: mask.width, height: mask.height, from: 0.5 };
        const [left, right] = [0, 1].map((side) =>
          readOutline(body, points[23 + side], points[11 + side], canvas.width / canvas.height),
        );
        outline = { left, right };
        outlineAt = t;
      }
      segmentationMasks?.forEach((used) => used.close());
      if (!points || t - outlineAt > OUTLINE_OLD_MS) outline = null;
      if (canvas) turner?.found(points, canvas.width / canvas.height, t);
      took = [...took.slice(1 - PACE_OF), performance.now() - begun];
      if (!points) return null;
      return toFrame(
        t,
        points.map((point) => turnBack(point, turn)),
        worldLandmarks[0].map((point) => turnBackInSpace(point, turn)),
        video.videoWidth / video.videoHeight,
        outline,
      );
    },
    pace: () => (took.length < PACE_OF ? null : [...took].sort((a, b) => a - b)[PACE_OF / 2]),
    close: () => landmarker.close(),
  };
}
