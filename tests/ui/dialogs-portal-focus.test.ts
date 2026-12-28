/**
 * K-070 / K-075: overlays rendered inline sat inside transformed ancestors, so
 * `position: fixed` resolved against them — the exercise sheet opened at
 * y=3641 and the chest "collect" button sat under the bottom navigation.
 * K-078: dialogs never received focus or an inert background, and custom
 * sheets/menus had no Escape handling.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("overlays render into <body> (K-070, K-075)", () => {
  it("MotionDialog portals to document.body", () => {
    const src = read("components/ui/MotionDialog.tsx");
    expect(src).toMatch(/return createPortal\(/);
    expect(src).toMatch(/setHost\(document\.body\)/);
  });

  it("the exercise detail sheet uses MotionDialog", () => {
    const src = read("components/library/ExerciseDetailSheet.tsx");
    expect(src).toContain("<MotionDialog");
    expect(src).not.toMatch(/className="keyboard-overlay fixed inset-0/);
  });

  it("the daily chest overlay renders through BodyPortal", () => {
    const src = read("components/market/DailyChestOpening.tsx");
    expect(src).toMatch(/<BodyPortal>\s*<div\s+data-app-overlay="open"/);
    expect(read("components/ui/BodyPortal.tsx")).toMatch(/createPortal\(children, host\)/);
  });
});

describe("dialogs take focus and trap it (K-078)", () => {
  it("MotionDialog's focus/inert effect waits for the mounted panel", () => {
    const src = read("components/ui/MotionDialog.tsx");
    expect(src).toMatch(/const panelReady = open && mounted && host !== null;/);
    expect(src).toMatch(/if \(!panelReady\) return;/);
    expect(src).toMatch(/\}, \[panelReady\]\);/);
  });

  it("the calorie history sheet is a MotionDialog", () => {
    const src = read("components/analytics/CalorieHistorySheet.tsx");
    expect(src).toContain("<MotionDialog");
    expect(src).not.toMatch(/role="dialog"/);
  });

  it("the mobile menu of the public site closes on Escape and returns focus", () => {
    const src = read("components/site/SiteNav.tsx");
    expect(src).toMatch(/event\.key !== "Escape"[\s\S]{0,80}setOpen\(false\);\s*toggleRef\.current\?\.focus\(\)/);
    expect(src).toMatch(/menuRef\.current\?\.querySelector<HTMLElement>\(/);
  });
});
