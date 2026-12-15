import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (name: string) => readFileSync(`components/kai-stage/${name}`, "utf8");

/**
 * First visits on slow phones ran at 2-14 fps because the stage did main
 * thread work on every frame. These keep the expensive patterns out.
 */
describe("Kai stage stays cheap", () => {
  const css = read("kai-stage.css");
  const engine = read("kai-engine.ts");
  const intro = read("kai-intro.ts");

  it("keyframes only move, scale and fade", () => {
    const frames = css.match(/@keyframes ks-[\w-]+\{(?:[^{}]*\{[^{}]*\})*\}/g) ?? [];
    expect(frames.length).toBeGreaterThan(20);
    for (const frame of frames) {
      expect(frame).not.toMatch(/filter|box-shadow|background|letter-spacing|width:|height:|top:|left:/);
    }
  });

  it("no backdrop blur or blend layer sits over the moving background", () => {
    expect(css).not.toMatch(/backdrop-filter|mix-blend-mode/);
    expect(css.match(/\.kstage \.kai-art\{[^}]*\}/)?.[0]).not.toContain("filter");
  });

  it("the face loop reads no layout or animation state", () => {
    const loop = engine.slice(engine.indexOf("const frame = "), engine.indexOf("  kick = () =>"));
    expect(loop.length).toBeGreaterThan(500);
    expect(loop).not.toMatch(/getAnimations|getBoundingClientRect|client(Width|Height)|offset(Width|Height|Top)|getComputedStyle/);
    expect(loop).toContain("if (moving) raf = requestAnimationFrame(frame)");
  });

  it("the intro animates transform and opacity only", () => {
    expect(intro).not.toMatch(/filter: "blur|letterSpacing:|paddingLeft:/);
  });
});
