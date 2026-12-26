import { describe, expect, it } from "vitest";
import type { Frame } from "@/lib/form-coach/frame";
import { createGlue } from "@/lib/form-coach/glue";

const frame = (t: number, x: number, v = 0.9): Frame => {
  const points = Array.from({ length: 33 }, () => ({ x, y: 0.5, z: 0, v }));
  return { t, points, world: points };
};
/** A model that needs `needs` ms per picture reads somebody whose place is `place(t)`. */
function watch(place: (t: number) => number | null, needs: number, until: number, v = 0.9) {
  const glue = createGlue();
  for (let t = 0; t + needs <= until; t += needs) {
    const x = place(t);
    glue.push(x === null ? null : frame(t, x, v), t, t + needs);
  }
  return glue;
}

describe("fitting the body to its picture", () => {
  it("draws every joint where it was in the picture that is shown, also when somebody moves fast", () => {
    const place = (t: number) => 0.5 + 0.2 * Math.sin(t / 300);
    for (const needs of [33, 66, 100]) {
      const glue = watch(place, needs, 3_000);
      const shown = glue.time(3_000);
      // Never newer than what was read, and never so old that somebody sees it.
      expect(shown).toBeLessThanOrEqual(3_000 - needs);
      expect(3_000 - shown).toBeLessThanOrEqual(280);
      expect(Math.abs(glue.at(shown)![11].x - place(shown)), `${needs} ms`).toBeLessThan(0.012);
    }
  });

  it("never shows an older picture after a newer one", () => {
    const glue = watch(() => 0.5, 40, 1_000);
    const first = glue.time(1_000);
    // One very slow reading.
    glue.push(frame(1_000, 0.5), 1_000, 1_400);
    expect(glue.time(1_010)).toBeGreaterThanOrEqual(first);
  });

  it("holds the body over a short gap, then faintly, then lets go", () => {
    const glue = watch((t) => (t < 1_000 ? 0.5 : null), 50, 2_500);
    expect(glue.at(1_200)![11].v).toBeGreaterThan(0.5);
    expect(glue.at(1_600)![11].v).toBeLessThan(0.5);
    expect(glue.at(2_100)).toBeNull();
  });

  it("does not drop a joint that was seen well a moment ago", () => {
    const glue = createGlue();
    for (let t = 0; t <= 1_500; t += 50) glue.push(frame(t, 0.5, t < 500 ? 0.9 : 0.2), t, t + 50);
    expect(glue.at(800)![15].v).toBeGreaterThanOrEqual(0.5);
    expect(glue.at(1_400)![15].v).toBeLessThan(0.5);
  });
});
