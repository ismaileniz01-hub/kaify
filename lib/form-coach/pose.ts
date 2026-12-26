import type { PoseLandmarker } from "@mediapipe/tasks-vision";
import { createPoseReader, makeSheet, type ModelSize, type ModelWish, type PoseNeeds, type PoseReader } from "./pose-reader";

/**
 * Keep equal to the exact version in package.json. Versions from 1.0.0 on send
 * usage logs to Google; 0.10.35 is the last one that contacts nobody.
 */
export const MEDIAPIPE_VERSION = "0.10.35";
const WASM_PATH = `/mediapipe/${MEDIAPIPE_VERSION}`;

export const modelPath = (size: ModelSize) => `/mediapipe/models/pose_landmarker_${size}.task`;

/** Weak phones get the smaller model: fewer, less exact points are better than a slideshow. */
function isWeakDevice(): boolean {
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return (memory !== undefined && memory <= 3) || (navigator.hardwareConcurrency ?? 8) <= 4;
}

/** Downloads and starts the pose model. Everything runs on this device. Works on the page and in a worker. */
export async function loadPoseReader(wish: ModelWish, needs: PoseNeeds): Promise<PoseReader> {
  const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
  const files = await FilesetResolver.forVisionTasks(WASM_PATH);
  type Made = { size: ModelSize; landmarker: PoseLandmarker; isAlive: () => boolean };
  const create = async (size: ModelSize, delegate: "GPU" | "CPU"): Promise<Made> => {
    // A phone short of memory takes the graphics chip away. Then the model answers "nobody" for ever and never says why.
    const canvas = makeSheet();
    let isAlive = true;
    canvas.addEventListener("webglcontextlost", () => (isAlive = false));
    const landmarker = await PoseLandmarker.createFromOptions(files, {
      canvas,
      baseOptions: { modelAssetPath: modelPath(size), delegate },
      runningMode: "VIDEO",
      numPoses: 1,
      outputSegmentationMasks: needs.outline,
      minPoseDetectionConfidence: 0.6,
      minPosePresenceConfidence: 0.6,
      minTrackingConfidence: 0.6,
    });
    return { size, landmarker, isAlive: () => isAlive };
  };

  const normal = () => create(wish === "light" || isWeakDevice() ? "lite" : "full", "GPU");
  const { size, landmarker, isAlive } = await (wish === "exact" ? create("heavy", "GPU").catch(normal) : normal()).catch(() =>
    create("lite", "CPU"),
  );
  return createPoseReader(landmarker, size, needs, isAlive);
}

export type { ModelSize, ModelWish, PoseNeeds, PoseReader };
