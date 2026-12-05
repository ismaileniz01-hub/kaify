/**
 * K-103: "as unknown as" hid missing table types. The count may only go down.
 */
import { execSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const CEILING = 45;

describe("double-cast ratchet (K-103)", () => {
  it(`app code has at most ${CEILING} "as unknown as" casts`, () => {
    const lines = execSync('git grep -n "as unknown as" -- "lib/*.ts" "lib/*.tsx" "app/*.ts" "app/*.tsx" "components/*.ts" "components/*.tsx"', { encoding: "utf8" })
      .split("\n")
      .filter((line) => line && !/\.test\.tsx?:/.test(line));
    expect(lines.length).toBeLessThanOrEqual(CEILING);
  });
});
