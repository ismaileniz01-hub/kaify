import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { demoOf } from "@/lib/exercise-demo";
import shapes from "@/lib/exercise-demos.json";
import { GYM_EXERCISE_GROUPS, HOME_EXERCISE_GROUPS } from "@/lib/exercise-library";
import { LIBRARY_KEYS } from "@/lib/form-judge/library-keys";
import { READY } from "@/lib/form-judge/moves";

describe("films of the exercises", () => {
  it("shows every exercise of the library, with files that exist", () => {
    for (const { exercises } of [...HOME_EXERCISE_GROUPS, ...GYM_EXERCISE_GROUPS]) {
      for (const { key } of exercises) {
        const demo = demoOf(key);
        expect(demo, key).not.toBeNull();
        for (const file of [demo!.video, demo!.poster]) expect(existsSync(`public${file}`), file).toBe(true);
      }
    }
  });

  it("has a film for every movement that is checked", () => {
    for (const move of READY) expect(demoOf(LIBRARY_KEYS[move]), move).not.toBeNull();
  });

  it("knows nothing about exercises that do not exist", () => {
    expect(demoOf("gym.nothing")).toBeNull();
    expect(new Set(Object.values(shapes))).toEqual(new Set(["tall", "wide"]));
  });
});
