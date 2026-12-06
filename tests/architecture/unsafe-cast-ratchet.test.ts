/**
 * K-103: "as unknown as" hid missing table types. The count may only go down.
 */
import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const CEILING = 45;

function grepCasts(): string[] {
  try {
    return execFileSync(
      "git",
      ["grep", "-n", "as unknown as", "--", "lib/*.ts", "lib/*.tsx", "app/*.ts", "app/*.tsx", "components/*.ts", "components/*.tsx"],
      { encoding: "utf8" },
    ).split("\n");
  } catch (error) {
    // git grep exits 1 when nothing matches: that is the goal, not a failure.
    if ((error as { status?: number }).status === 1) return [];
    throw error;
  }
}

describe("double-cast ratchet (K-103)", () => {
  it(`app code has at most ${CEILING} "as unknown as" casts`, () => {
    const lines = grepCasts().filter((line) => line && !/\.test\.tsx?:/.test(line));
    expect(lines.length).toBeLessThanOrEqual(CEILING);
  });
});
