import { describe, expect, it } from "vitest";
import { COACH_RHYTHM, waitBefore, writingTimeMs, writtenWords } from "@/lib/chat/typed-reveal";
import { withSavedId, type LiveMessage } from "@/components/chat/live-chat-message";

const join = (text: string) => writtenWords(text).map((w) => w.space + w.text).join("");
const REPLY = "Bugün göğüs günü. Dört set bench press, sekiz tekrar. Son sette iki tekrar daha kalsın.";

describe("writtenWords", () => {
  it("keeps every word, space and line break", () => {
    expect(join(REPLY)).toBe(REPLY);
    expect(join("a\n\n- b\n- c")).toBe("a\n\n- b\n- c");
    expect(writtenWords("  ")).toEqual([]);
  });

  it("carries bold over to each word, without the stars", () => {
    expect(writtenWords("Yap **4 set** şimdi").map((w) => [w.text, w.bold])).toEqual([
      ["Yap", false],
      ["4", true],
      ["set", true],
      ["şimdi", false],
    ]);
    expect(join("**a**b")).toBe("ab");
  });

  it("splits scripts without spaces, and does not move them as blocks", () => {
    const words = writtenWords("今日は胸の日です");
    expect(words.length).toBeGreaterThan(2);
    expect(words.map((w) => w.text).join("")).toBe("今日は胸の日です");
    expect(words.some((w) => w.block)).toBe(false);
    expect(writtenWords("https://example.com/a-very-long-address")[0]!.block).toBe(false);
  });
});

describe("each coach's rhythm", () => {
  it("is different for the four coaches", () => {
    const times = (["alex", "maya", "leo", "kai"] as const).map((coach) => writingTimeMs(REPLY, coach));
    expect(new Set(times).size).toBe(4);
    expect(new Set(Object.values(COACH_RHYTHM).map((r) => JSON.stringify(r))).size).toBe(4);
  });

  it("takes long enough to be seen and never keeps anyone waiting", () => {
    for (const coach of ["alex", "maya", "leo", "kai"] as const) {
      expect(writingTimeMs(REPLY, coach)).toBeGreaterThan(500);
      expect(writingTimeMs("Kısa ama uzun. ".repeat(200), coach)).toBe(3200);
      expect(writingTimeMs("Selam!", coach)).toBe(0);
    }
  });

  it("rests after a sentence, except Leo, who scans on", () => {
    const words = writtenWords("Bir. İki");
    expect(waitBefore(words, 1, "maya")).toBe(COACH_RHYTHM.maya.gap + COACH_RHYTHM.maya.rest);
    expect(waitBefore(words, 1, "leo")).toBe(COACH_RHYTHM.leo.gap);
  });
});

describe("withSavedId", () => {
  const msg: LiveMessage = { id: "local-1", from: "coach", text: "a", time: "" };

  it("takes the saved id and stays the same bubble", () => {
    const saved = withSavedId(msg, "db-1");
    expect(saved).toMatchObject({ id: "db-1", rowKey: "local-1" });
    expect(withSavedId(saved, "db-2")).toMatchObject({ id: "db-2", rowKey: "local-1" });
    expect(withSavedId(msg, null)).toBe(msg);
  });
});
