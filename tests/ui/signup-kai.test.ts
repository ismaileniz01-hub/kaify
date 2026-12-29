/**
 * Kai on the first sign-up screen: he shows the four forms on the days the
 * product really changes him, and he answers what the person does.
 */
import { readFileSync } from "fs";
import { describe, expect, it } from "vitest";
import { moodAtEmail } from "@/components/auth/SignupKai";
import { KAI_LEVEL_THRESHOLDS } from "@/lib/kai-level";
import { componentSource } from "../helpers/source";
import en from "@/lib/lang/en.json";
import tr from "@/lib/lang/tr.json";

const kai = componentSource("components/auth/SignupKai.tsx");

describe("Kai at sign-up", () => {
  it("takes the days from the product, not from the page", () => {
    expect(kai).toContain("KAI_LEVEL_THRESHOLDS.map");
    expect(KAI_LEVEL_THRESHOLDS.map((step) => Math.max(1, step.minStreak))).toEqual([1, 31, 61, 120]);
  });

  it("has a line for every reaction, in both written languages", () => {
    for (const mood of ["grow", "happy", "ready", "ask"]) {
      for (const dict of [en, tr] as Record<string, string>[]) expect(dict[`signup.kai.${mood}`]).toBeTruthy();
    }
    expect(en["signup.kai.day"]).toContain("{day}");
  });

  it("answers the form: typing, a right email, the terms", () => {
    expect(moodAtEmail(true, " ", false, false)).toBe("idle");
    expect(moodAtEmail(true, "deniz@", false, false)).toBe("typing");
    expect(moodAtEmail(true, "deniz@example.com", false, false)).toBe("happy");
    expect(moodAtEmail(true, "deniz@example.com", true, false)).toBe("ready");
    expect(moodAtEmail(true, "", false, true)).toBe("ask");
    expect(moodAtEmail(false, "deniz@example.com", true, false)).toBe("idle");
  });

  it("does not play the tour for people who asked for less motion", () => {
    expect(kai).toContain("prefers-reduced-motion: reduce");
    const css = readFileSync("app/styles/marketing/signup-kai.css", "utf8");
    expect(css.indexOf("animation: join-kai-hop")).toBeGreaterThan(css.indexOf("prefers-reduced-motion: no-preference"));
  });
});
