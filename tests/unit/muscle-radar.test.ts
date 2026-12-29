import { describe, expect, it } from "vitest";
import { RADAR_ORDER, buildMuscleRadar } from "@/lib/chat/muscle-radar";
import { radarPoint, radarShape } from "@/lib/analytics/radar";
import { MUSCLE_GROUPS } from "@/lib/validations/analysis.schema";

const FULL = { shoulders: 68, chests: 72, biceps: 70, core: 61, upper_legs: 74, calves: 58, triceps: 66, back: 78 };

describe("Leo's radar", () => {
  it("has a place for every muscle Leo can score", () => {
    expect([...RADAR_ORDER].sort()).toEqual([...MUSCLE_GROUPS].sort());
  });

  it("leaves two muscles to the bars", () => {
    expect(buildMuscleRadar({ chests: 70, core: 60 }, null)).toBeNull();
  });

  it("draws only what the photo showed, and no history on a first scan", () => {
    const radar = buildMuscleRadar({ core: 61, chests: 72, shoulders: 68, protein: 9 }, null)!;
    expect(radar.muscles.map((m) => m.muscle)).toEqual(["shoulders", "chests", "core"]);
    expect(radar).toMatchObject({ before: null, changes: [], best: null });
  });

  it("shows the last scan's outline only when it scored the same muscles", () => {
    const last = { ...FULL, back: 72, core: 65 };
    expect(buildMuscleRadar(FULL, last)!.before).toEqual([68, 72, 70, 65, 74, 58, 66, 72]);
    expect(buildMuscleRadar(FULL, { back: 72 })!.before).toBeNull();
  });

  it("names the biggest moves, losses included, and the best gain", () => {
    const radar = buildMuscleRadar(FULL, { ...FULL, back: 72, core: 65, chests: 71, calves: 57 })!;
    expect(radar.changes.map((m) => [m.muscle, m.change])).toEqual([["back", 6], ["core", -4], ["chests", 1]]);
    expect(radar.best).toBe("back");
    expect(buildMuscleRadar(FULL, { ...FULL, back: 80 })!.best).toBeNull();
  });
});

describe("radar geometry", () => {
  const frame = { cx: 100, cy: 100, radius: 50 };
  it("starts at the top and turns clockwise", () => {
    expect(radarPoint(frame, 0, 4, 100)).toEqual({ x: 100, y: 50 });
    expect(radarPoint(frame, 1, 4, 50)).toEqual({ x: 125, y: 100 });
    expect(radarShape(frame, [100, 100, 100, 100])).toBe("100,50 150,100 100,150 50,100");
  });
});
