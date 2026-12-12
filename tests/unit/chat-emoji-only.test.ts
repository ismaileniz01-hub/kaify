import { describe, expect, it } from "vitest";
import { emojiOnlyCount } from "@/lib/chat/emoji-only";

describe("emoji-only messages", () => {
  it("counts one to three emoji, joined sequences as one", () => {
    expect(emojiOnlyCount("🔥")).toBe(1);
    expect(emojiOnlyCount(" 💪🔥 ")).toBe(2);
    expect(emojiOnlyCount("👍🏽")).toBe(1);
    expect(emojiOnlyCount("👨‍👩‍👧")).toBe(1);
    expect(emojiOnlyCount("❤️ 🥗 💧")).toBe(3);
  });

  it("leaves text, digits and longer runs in a bubble", () => {
    expect(emojiOnlyCount("")).toBe(0);
    expect(emojiOnlyCount("ok 👍")).toBe(0);
    expect(emojiOnlyCount("1")).toBe(0);
    expect(emojiOnlyCount("#")).toBe(0);
    expect(emojiOnlyCount("🔥🔥🔥🔥")).toBe(0);
  });
});
