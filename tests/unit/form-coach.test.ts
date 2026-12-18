import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GYM_EXERCISE_GROUPS, HOME_EXERCISE_GROUPS } from "@/lib/exercise-library";
import { EXERCISES } from "@/lib/form-coach/exercises";
import { getInstruction, toFormKey, type Instruction } from "@/lib/form-coach/instruction";
import { ISSUES } from "@/lib/form-coach/issues";
import { formTextLang, FULL_TEXT, LIVE_TEXT, loadFormText, MACHINE_GUIDES, type FormText } from "@/lib/form-coach/load-text";
import { canCountFrom } from "@/lib/form-coach/places";
import { PATTERNS } from "@/lib/form-coach/patterns";
import { SIGNALS } from "@/lib/form-coach/signals";
import { EASY_TO_MISS } from "@/lib/form-coach/tolerances";
import { MUSCLE_IDS } from "@/lib/form-coach/types";
import { LANG_OPTIONS } from "@/lib/lang-context";

const libraryKeys = [...GYM_EXERCISE_GROUPS, ...HOME_EXERCISE_GROUPS].flatMap((group) =>
  group.exercises.map(({ key }) => toFormKey(key)),
);
const TEXT_DIR = join(process.cwd(), "lib/form-coach/text");
const textOf = (lang: string) =>
  JSON.parse(readFileSync(join(TEXT_DIR, `${lang}.json`), "utf8")) as FormText;
const textLangs = readdirSync(TEXT_DIR).map((file) => file.replace(".json", ""));
const instructionOf = (key: string) => getInstruction(key) as Instruction;

describe("form coach instructions", () => {
  it("cover exactly the exercises of the library", () => {
    expect(Object.keys(EXERCISES).sort()).toEqual([...new Set(libraryKeys)].sort());
  });

  it.each(Object.keys(EXERCISES))("%s resolves to a usable instruction", (key) => {
    const instruction = instructionOf(`library.ex.${key}`);
    expect(instruction.key).toBe(key);
    expect(instruction.muscles.main.length).toBeGreaterThan(0);
    // Every known mistake is either checked or openly listed as not checked.
    const sorted = (ids: string[]) => [...ids].sort();
    const told = new Set([...instruction.checks.map(({ id }) => id), ...instruction.notChecked]);
    expect(sorted([...told])).toEqual(sorted(instruction.issues));
    // Only what is easy to miss may be in both lists.
    const inBoth = instruction.notChecked.filter((id) => instruction.checks.some((check) => check.id === id));
    expect(inBoth).toEqual(EASY_TO_MISS[key] ?? []);
    for (const signal of instruction.signals) expect(SIGNALS).toHaveProperty(signal);
    if (instruction.level === "timer") {
      expect(instruction.checks).toEqual([]);
    } else {
      expect(instruction.landmarks.length).toBeGreaterThan(0);
    }
    if (instruction.level === "count") {
      expect(instruction.checks.every(({ detect }) => detect.by !== "signal")).toBe(true);
    }
    if (instruction.level === "full" || instruction.level === "partial") {
      expect(instruction.checks.length).toBeGreaterThan(0);
    }
  });

  it("uses every pattern and issue", () => {
    const specs = Object.values(EXERCISES);
    expect(Object.keys(PATTERNS).filter((id) => !specs.some((s) => s.pattern === id))).toEqual([]);
    expect(Object.keys(ISSUES).filter((id) => !specs.some((s) => s.issues.includes(id as never)))).toEqual([]);
  });

  it("counts a squat from the side only when no plates are in the way", () => {
    expect(canCountFrom(instructionOf("gym.barbell_squat"), "side")).toBe(false);
    expect(canCountFrom(instructionOf("gym.goblet_squat"), "side")).toBe(true);
    expect(canCountFrom(instructionOf("home.bodyweight_squat"), "side")).toBe(true);
    expect(canCountFrom(instructionOf("gym.assisted_pull_up"), "front")).toBe(false);
  });

  it("judges the body line of a knee push-up down to the knees, not to the feet", () => {
    const { checks } = instructionOf("home.knee_pushups");
    for (const id of ["hips_sag", "hips_high"]) {
      expect(checks.find((check) => check.id === id)?.detect).toMatchObject({ signal: "bridge_line" });
    }
  });

  it("returns null for unknown keys", () => {
    expect(getInstruction("library.ex.gym.unknown")).toBeNull();
    expect(getInstruction("toString")).toBeNull();
  });
});

describe("form coach texts", () => {
  const english = textOf("en");
  const shape = (value: unknown): unknown =>
    typeof value === "string"
      ? "text"
      : Array.isArray(value)
        ? value.map(shape)
        : Object.fromEntries(
            Object.entries(value as object).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, shape(v)]),
          );
  const strings = (value: unknown): string[] =>
    typeof value === "string" ? [value] : Object.values(value as object).flatMap(strings);

  it("names every id the instructions use", () => {
    expect(Object.keys(english.issues).sort()).toEqual(Object.keys(ISSUES).sort());
    expect(Object.keys(english.muscle).sort()).toEqual([...MUSCLE_IDS].sort());
    for (const key of Object.keys(EXERCISES)) {
      const { textKey, breath, tempo, view, level } = instructionOf(key);
      expect(english.exercises, key).toHaveProperty([textKey]);
      expect(english.breath[breath] && english.tempo[tempo] && english.view[view] && english.level[level]).toBeTruthy();
    }
  });

  it.each(textLangs)("%s is complete", (lang) => {
    const text = textOf(lang);
    expect(shape({ ...text, exercises: {} })).toEqual(shape({ ...english, exercises: {} }));
    const guides = (LIVE_TEXT as readonly string[]).includes(lang) ? [] : Object.keys(english.exercises).sort();
    expect(Object.keys(text.exercises).sort()).toEqual(guides);
    for (const [key, exercise] of Object.entries(text.exercises)) {
      expect(exercise.setup.length, key).toBeGreaterThan(1);
      expect(exercise.steps.length, key).toBeGreaterThan(1);
      // A missing warning would hide a risk from speakers of that language.
      expect(Boolean(exercise.safety), key).toBe(Boolean(english.exercises[key].safety));
    }
    const places = (line: string) => line.match(/\{\w+\}/g)?.sort() ?? [];
    expect(strings(text).filter((line) => !line.trim() || /[{}<>|]/.test(line.replace(/\{(n|m|name)\}/g, "")))).toEqual([]);
    for (const [id, line] of Object.entries(english.ui)) expect(places(text.ui[id as keyof typeof text.ui]), id).toEqual(places(line));
  });

  it("every app language loads a guide", async () => {
    for (const { code } of LANG_OPTIONS) {
      const loaded = await loadFormText(code);
      expect(loaded.lang).toBe(formTextLang(code));
      expect(loaded.text.ui.setup).toBeTruthy();
      // Without its own guides a language shows the English ones, and says so.
      expect(Object.keys(loaded.text.exercises)).toEqual(Object.keys(english.exercises));
      expect(loaded.isMachineGuide).toBe((MACHINE_GUIDES as readonly string[]).includes(loaded.lang));
      expect(loaded.guideLang).toBe((LIVE_TEXT as readonly string[]).includes(loaded.lang) ? "en" : loaded.lang);
    }
    expect([...FULL_TEXT, ...MACHINE_GUIDES, ...LIVE_TEXT].sort()).toEqual([...textLangs].sort());
    expect(textLangs.filter((lang) => formTextLang(lang as "en") !== lang)).toEqual([]);
    // Nobody has to read the coach in another language than their own.
    for (const { code } of LANG_OPTIONS) expect(formTextLang(code), code).toBe(code.split("-")[0] === "es" ? "es" : code);
  });
});
