import { afterEach, describe, expect, it } from "vitest";
import { buildReplyText, replySnippet, splitReplyQuote } from "@/lib/chat/reply-quote";
import { firstUnreadId, latestAt, readSeen, writeSeen } from "@/lib/chat/unread";

describe("reply quotes", () => {
  it("puts a one-line snippet above the message", () => {
    expect(buildReplyText("Salmon,\n bulgur and yoghurt", "Recipe?")).toBe(
      "> Salmon, bulgur and yoghurt\nRecipe?",
    );
    expect(buildReplyText("   ", "Hi")).toBe("Hi");
  });

  it("clips long quotes and never nests them", () => {
    const long = "a".repeat(200);
    expect(replySnippet(long)).toHaveLength(120);
    expect(replySnippet(long).endsWith("…")).toBe(true);
    expect(replySnippet("> old\nnew text")).toBe("new text");
  });

  it("splits a reply back into quote and body", () => {
    expect(splitReplyQuote("> Salmon\nRecipe?")).toEqual({ quote: "Salmon", body: "Recipe?" });
    expect(splitReplyQuote("plain")).toEqual({ quote: null, body: "plain" });
    expect(splitReplyQuote("> only a quote\n  ")).toEqual({ quote: null, body: "> only a quote\n  " });
  });
});

describe("unread divider", () => {
  const rows = [
    { id: "1", from: "coach", at: "2026-12-10T10:00:00Z" },
    { id: "2", from: "user", at: "2026-12-10T11:00:00Z" },
    { id: "3", from: "coach", at: "2026-12-11T09:00:00Z" },
    { id: "4", from: "user" },
  ];

  it("marks the first coach message after the last visit", () => {
    expect(firstUnreadId(rows, "2026-12-10T12:00:00Z")).toBe("3");
  });

  it("stays away on a first visit, a bad date, or when everything is new", () => {
    expect(firstUnreadId(rows, null)).toBeNull();
    expect(firstUnreadId(rows, "nope")).toBeNull();
    expect(firstUnreadId(rows, "2026-12-01T00:00:00Z")).toBeNull();
    expect(firstUnreadId(rows, "2026-12-12T00:00:00Z")).toBeNull();
  });

  it("finds the newest time and remembers visits per coach", () => {
    expect(latestAt(rows)).toBe("2026-12-11T09:00:00Z");
    expect(latestAt([{}])).toBeNull();
    writeSeen("maya", "2026-12-11T09:00:00Z");
    expect(readSeen("maya")).toBe("2026-12-11T09:00:00Z");
    expect(readSeen("leo")).toBeNull();
  });

  afterEach(() => localStorage.clear());
});
