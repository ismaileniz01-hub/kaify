/**
 * K-079: 27 of 38 signup-wizard choices did not announce their selected
 * state, and the next step's heading was never focused, so a screen-reader
 * user could not tell what was chosen or that the step changed.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const src = readFileSync(join(process.cwd(), "components/auth/SignupWizard.tsx"), "utf8");

describe("signup wizard announces choices and steps (K-079)", () => {
  it("every choice button exposes aria-pressed", () => {
    const buttons = src
      .split("<button")
      .slice(1)
      .map((chunk) => chunk.slice(0, chunk.search(/\r?\n\s*>/)));
    const choices = buttons.filter((b) => /onClick=\{\(\) => set[A-Z]\w*\(/.test(b));
    expect(choices.length).toBeGreaterThanOrEqual(9);
    const missing = choices.filter((b) => !b.includes("aria-pressed="));
    expect(missing).toEqual([]);
  });

  it("focuses the step heading when the step changes", () => {
    expect(src).toMatch(/<h2 ref=\{stepTitleRef\} tabIndex=\{-1\}/);
    expect(src).toMatch(/stepTitleRef\.current\?\.focus\(/);
    expect(src).toMatch(/\}, \[stepIndex\]\);/);
  });
});
