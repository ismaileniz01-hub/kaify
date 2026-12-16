import type { PoseLandmarker } from "@mediapipe/tasks-vision";
import { toFrame, type Frame } from "./frame";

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

const PACE_OF = 30;

/** Weak phones get the smaller model: fewer, less exact points are better than a slideshow. */
function isWeakDevice(): boolean {
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return (memory !== undefined && memory <= 3) || (navigator.hardwareConcurrency ?? 8) <= 4;
}

/** Downloads and starts the pose model. Everything runs on this device. */
export async function loadPoseReader(exact: boolean): Promise<PoseReader> {
  const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
  const files = await FilesetResolver.forVisionTasks(WASM_PATH);
  const create = async (size: ModelSize, delegate: "GPU" | "CPU"): Promise<{ size: ModelSize; landmarker: PoseLandmarker }> => ({
    size,
    landmarker: await PoseLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: modelPath(size), delegate },
      runningMode: "VIDEO",
      numPoses: 1,
      minPoseDetectionConfidence: 0.6,
      minPosePresenceConfidence: 0.6,
      minTrackingConfidence: 0.6,
    }),
  });

  const normal = () => create(isWeakDevice() ? "lite" : "full", "GPU");
  const { size, landmarker } = await (exact ? create("heavy", "GPU").catch(normal) : normal()).catch(() =>
    create("lite", "CPU"),
  );
  let last = 0;
  let took: number[] = [];
  return {
    size,
    read(video, t) {
      // The model refuses a time that does not move forward.
      last = Math.max(last + 1, t);
      const begun = performance.now();
      const { landmarks, worldLandmarks } = landmarker.detectForVideo(video, last);
      took = [...took.slice(1 - PACE_OF), performance.now() - begun];
      return landmarks[0] ? toFrame(t, landmarks[0], worldLandmarks[0], video.videoWidth / video.videoHeight) : null;
    },
    pace: () => (took.length < PACE_OF ? null : [...took].sort((a, b) => a - b)[PACE_OF / 2]),
    close: () => landmarker.close(),
  };
}
