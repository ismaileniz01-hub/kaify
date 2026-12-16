import type { NormalizedLandmark, PoseLandmarker } from "@mediapipe/tasks-vision";
import { toFrame, type Frame } from "./frame";

/**
 * Keep equal to the exact version in package.json. Versions from 1.0.0 on send
 * usage logs to Google; 0.10.35 is the last one that contacts nobody.
 */
export const MEDIAPIPE_VERSION = "0.10.35";
const WASM_PATH = `/mediapipe/${MEDIAPIPE_VERSION}`;
const modelPath = (size: "full" | "lite") => `/mediapipe/models/pose_landmarker_${size}.task`;

export type PoseReader = {
  /** Landmarks of the person in the picture, or null. `drawable` is for the overlay. */
  read(video: HTMLVideoElement, t: number): { frame: Frame | null; drawable: NormalizedLandmark[] };
  close(): void;
};

/** Weak phones get the smaller model: fewer, less exact points are better than a slideshow. */
function isWeakDevice(): boolean {
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return (memory !== undefined && memory <= 3) || (navigator.hardwareConcurrency ?? 8) <= 4;
}

/** Downloads and starts the pose model. Everything runs on this device. */
export async function loadPoseReader(): Promise<PoseReader> {
  const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
  const files = await FilesetResolver.forVisionTasks(WASM_PATH);
  const create = (size: "full" | "lite", delegate: "GPU" | "CPU"): Promise<PoseLandmarker> =>
    PoseLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: modelPath(size), delegate },
      runningMode: "VIDEO",
      numPoses: 1,
      minPoseDetectionConfidence: 0.6,
      minPosePresenceConfidence: 0.6,
      minTrackingConfidence: 0.6,
    });

  const landmarker = await create(isWeakDevice() ? "lite" : "full", "GPU").catch(() => create("lite", "CPU"));
  let last = 0;
  return {
    read(video, t) {
      // The model refuses a time that does not move forward.
      last = Math.max(last + 1, t);
      const { landmarks, worldLandmarks } = landmarker.detectForVideo(video, last);
      if (!landmarks[0]) return { frame: null, drawable: [] };
      const aspect = video.videoWidth / video.videoHeight;
      return { frame: toFrame(t, landmarks[0], worldLandmarks[0], aspect), drawable: landmarks[0] };
    },
    close: () => landmarker.close(),
  };
}
