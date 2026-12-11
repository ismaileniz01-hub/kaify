import { describe, expect, it } from "vitest";
import { consumeAlexDraft, setAlexDraft } from "@/lib/chat/alex-draft";

describe("alex draft", () => {
  it("stores a one-shot composer draft", () => {
    setAlexDraft("I just did wall sits");
    expect(consumeAlexDraft()).toBe("I just did wall sits");
    expect(consumeAlexDraft()).toBeNull();
  });
});

describe("coach drafts", () => {
  it("keeps one draft per coach and hands it over once", async () => {
    const { consumeChatDraft, setChatDraft } = await import("@/lib/chat/alex-draft");
    setChatDraft("maya", "  I drank a glass of water ");
    setChatDraft("leo", "   ");
    expect(consumeChatDraft("leo")).toBeNull();
    expect(consumeChatDraft("maya")).toBe("I drank a glass of water");
    expect(consumeChatDraft("maya")).toBeNull();
  });
});
