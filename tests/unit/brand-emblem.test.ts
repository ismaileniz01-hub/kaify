import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EMBLEM_PARTS, EMBLEM_VIEW_BOX } from "@/components/brand/emblem-shape";
import { kaiStageIntro } from "@/components/kai-stage/kai-stage-markup";

describe("brand emblem", () => {
  it("has the same shape on the site and in the file the app icons are made from", () => {
    const svg = readFileSync("public/brand/kaify-mark.svg", "utf8");
    expect(svg).toContain(`viewBox="${EMBLEM_VIEW_BOX}"`);
    expect(svg.match(/<path/g)).toHaveLength(EMBLEM_PARTS.length);
    for (const { fill, d } of EMBLEM_PARTS) {
      expect(svg).toContain(`fill="${fill}"`);
      expect(svg).toContain(`d="${d}"`);
    }
  });

  it("closes the sign-in intro", () => {
    const intro = kaiStageIntro({ tagline: "", tap: "", skip: "" });
    for (const { d } of EMBLEM_PARTS) expect(intro).toContain(d);
    expect(intro).not.toContain("<circle");
  });
});
