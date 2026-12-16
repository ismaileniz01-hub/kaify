import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MEDIAPIPE_VERSION } from "@/lib/form-coach/pose";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");
const installed = "node_modules/@mediapipe/tasks-vision";

describe("pose model of the live form check", () => {
  it("is pinned to the exact version the app asks for", () => {
    expect(JSON.parse(read("package.json")).dependencies["@mediapipe/tasks-vision"]).toBe(MEDIAPIPE_VERSION);
    expect(JSON.parse(read(`${installed}/package.json`)).version).toBe(MEDIAPIPE_VERSION);
  });

  // Versions from 1.0.0 on report usage to Google. The privacy policy promises that nothing is sent.
  it("contains no address it could report usage to", () => {
    const files = ["vision_bundle.mjs", ...readdirSync(join(root, installed, "wasm")).map((name) => `wasm/${name}`)];
    for (const file of files) {
      expect(readFileSync(join(root, installed, file), "latin1").includes("odml.pa.googleapis.com"), file).toBe(false);
    }
  });

  it("ships all models with the app", () => {
    for (const size of ["heavy", "full", "lite"]) {
      expect(existsSync(join(root, `public/mediapipe/models/pose_landmarker_${size}.task`))).toBe(true);
    }
  });

  it("may use the camera on our own pages only", () => {
    for (const file of ["middleware.ts", "next.config.mjs", "public/_headers", "vercel.json"]) {
      expect(read(file), file).toContain("camera=(self)");
    }
  });
});
