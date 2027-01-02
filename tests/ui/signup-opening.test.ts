/**
 * The first sign-up screen: the form alone in the middle, four rings that show
 * how far it is filled in. Kai waits on the next steps, with the days the
 * product really changes him.
 */
import { readFileSync } from "fs";
import { describe, expect, it } from "vitest";
import { openingState } from "@/components/auth/SignupOpening";
import { KAI_LEVEL_THRESHOLDS } from "@/lib/kai-level";
import { componentSource } from "../helpers/source";

const kai = componentSource("components/auth/SignupKai.tsx");

describe("first sign-up screen", () => {
  it("follows the form: typing, a right email, everything ready", () => {
    expect(openingState(" ", true)).toBe("idle");
    expect(openingState("deniz@", true)).toBe("typing");
    expect(openingState("deniz@example.com", false)).toBe("email");
    expect(openingState(" deniz@example.com ", true)).toBe("ready");
  });

  it("starts no animation before asking whether the person wants motion", () => {
    const css = readFileSync("app/styles/marketing/signup-opening.css", "utf8");
    expect(css.indexOf("animation:")).toBeGreaterThan(css.indexOf("prefers-reduced-motion: no-preference"));
    expect(componentSource("components/auth/SignupOpening.tsx")).toContain("prefers-reduced-motion: reduce");
  });
});

describe("Kai on the next steps", () => {
  it("takes the days from the product, not from the page", () => {
    expect(kai).toContain("KAI_LEVEL_THRESHOLDS.map");
    expect(KAI_LEVEL_THRESHOLDS.map((step) => Math.max(1, step.minStreak))).toEqual([1, 31, 61, 120]);
    expect(kai).toContain("prefers-reduced-motion: no-preference");
  });
});
