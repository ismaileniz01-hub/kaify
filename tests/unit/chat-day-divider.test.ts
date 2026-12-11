import { describe, expect, it } from "vitest";
import {
  chatDayKey,
  chatDayLabel,
  shouldOfferQuickReplies,
  startsNewDay,
} from "@/lib/chat/day-divider";

const now = new Date(2026, 11, 11, 15, 0);
const at = (d: number, h = 10) => new Date(2026, 11, d, h).toISOString();
const t = (key: string) => key;

describe("chat day dividers", () => {
  it("keys messages by local day and treats unsent ones as now", () => {
    expect(chatDayKey(at(11), now)).toBe(chatDayKey(undefined, now));
    expect(chatDayKey("not a date", now)).toBe(chatDayKey(undefined, now));
    expect(chatDayKey(at(10), now)).not.toBe(chatDayKey(at(11), now));
  });

  it("starts a day on the first message and on each change", () => {
    const rows = [{ at: at(9) }, { at: at(9, 18) }, { at: at(11) }, {}];
    expect(rows.map((_, i) => startsNewDay(rows, i, now))).toEqual([true, false, true, false]);
    expect(startsNewDay(rows, 9, now)).toBe(false);
  });

  it("names today and yesterday, dates the rest", () => {
    expect(chatDayLabel(at(11), "en", t, now)).toBe("home.today");
    expect(chatDayLabel(undefined, "en", t, now)).toBe("home.today");
    expect(chatDayLabel(at(10), "en", t, now)).toBe("common.yesterday");
    expect(chatDayLabel(at(3), "en", t, now)).toMatch(/Dec/);
    expect(chatDayLabel(new Date(2025, 5, 2).toISOString(), "en", t, now)).toMatch(/2025/);
  });
});

describe("quick replies", () => {
  const idle = { busy: false, draft: "", hasPhoto: false };

  it("appear after a finished coach reply", () => {
    expect(shouldOfferQuickReplies([{ from: "user" }, { from: "coach" }], idle)).toBe(true);
  });

  it("stay away while typing, sending, streaming or on the user's turn", () => {
    expect(shouldOfferQuickReplies([], idle)).toBe(false);
    expect(shouldOfferQuickReplies([{ from: "user" }], idle)).toBe(false);
    expect(shouldOfferQuickReplies([{ from: "coach", streaming: true }], idle)).toBe(false);
    expect(shouldOfferQuickReplies([{ from: "coach" }], { ...idle, draft: "hi" })).toBe(false);
    expect(shouldOfferQuickReplies([{ from: "coach" }], { ...idle, busy: true })).toBe(false);
    expect(shouldOfferQuickReplies([{ from: "coach" }], { ...idle, hasPhoto: true })).toBe(false);
  });
});
