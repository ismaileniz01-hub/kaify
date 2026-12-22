import { describe, expect, it } from "vitest";
import { secondBubbleDelayMs, splitCoachBubbles } from "@/lib/chat/split-bubbles";

describe("splitCoachBubbles", () => {
  it("splits a short reaction from the rest", () => {
    expect(splitCoachBubbles("Oha!\n\n80 mi bastın?")).toEqual({ lead: "Oha!", rest: "80 mi bastın?" });
  });
  it("keeps one bubble for plain text, a heading, a list or a long opening", () => {
    for (const text of ["Oha!", "Oha!\n80 mi?", "Oha!\n\n", "Program:\n\nPzt squat", "- squat\n\n- bench", "1. squat\n\n2. bench", `${"a".repeat(141)}\n\nb`]) {
      expect(splitCoachBubbles(text)).toBeNull();
    }
  });
  it("never changes its mind while the reply streams in", () => {
    const full = "Oha!\n\n80 mi bastın?\n\nHelal.";
    let split = false;
    for (let i = 1; i <= full.length; i += 1) {
      const parts = splitCoachBubbles(full.slice(0, i));
      if (split) expect(parts?.lead).toBe("Oha!");
      split ||= parts !== null;
    }
    expect(split).toBe(true);
  });
  it("types longer for longer text, up to 1.5 s", () => {
    expect(secondBubbleDelayMs("kısa")).toBeLessThan(secondBubbleDelayMs("a".repeat(60)));
    expect(secondBubbleDelayMs("a".repeat(900))).toBe(1500);
  });
});
