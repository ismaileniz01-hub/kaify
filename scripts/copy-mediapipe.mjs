/**
 * Puts MediaPipe's WebAssembly files under public/, so the live form check is
 * served by us and never contacts Google. Runs before `dev` and `build`.
 * The folder carries the version: browsers may keep the files for a year.
 */
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const source = join(root, "node_modules/@mediapipe/tasks-vision");
const { version } = JSON.parse(readFileSync(join(source, "package.json"), "utf8"));
const base = join(root, "public/mediapipe");
const target = join(base, version);

for (const name of readdirSync(base)) {
  if (name !== "models" && name !== version) rmSync(join(base, name), { recursive: true, force: true });
}
mkdirSync(target, { recursive: true });
for (const name of readdirSync(join(source, "wasm"))) {
  // The "module" build is only needed inside workers, which we do not use.
  if (!name.includes("_module_")) copyFileSync(join(source, "wasm", name), join(target, name));
}
console.log(`[mediapipe] ${version} copied to public/mediapipe`);
