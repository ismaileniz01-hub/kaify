/** What the coach knows on this turn: local time, the gap, worn lines, two bubbles. */
import { describe, expect, it } from "vitest";
import type { ChatTurn } from "@/lib/ai/types";
import { compilePrompt } from "@/lib/kaios/compiler/prompt";
import { gapLine, markSittings, nowLine, wornLines } from "@/lib/kaios/compiler/turn-moment";
import { buildRuntimeContext } from "@/lib/kaios/context/builder";

const TZ = "Europe/Istanbul";
const now = new Date("2026-12-17T20:40:00Z"); // 23:40 in Istanbul
const clock = (lastMessageAt: string | null, timezone = TZ) => ({ now, timezone, lastMessageAt });
const say = (role: "user" | "assistant", content: string, at?: string): ChatTurn => ({ role, content, at });

describe("time", () => {
  it("gives their local weekday and hour", () => {
    expect(nowLine(clock(null))).toContain("Thursday 23:40, late evening");
  });
  it("stays silent when the zone was never told", () => {
    expect(nowLine(clock(null, "UTC"))).toBeNull();
    expect(nowLine(clock(null, "Not/AZone"))).toBeNull();
  });
  it("counts the gap in their calendar days", () => {
    expect(gapLine(clock("2026-12-17T19:30:00Z"))).toBeNull();
    expect(gapLine(clock("2026-12-17T08:00:00Z"))).toContain("earlier today");
    expect(gapLine(clock("2026-12-16T21:30:00Z"))).toContain("earlier today"); // 00:30 the same day for them
    expect(gapLine(clock("2026-12-16T18:00:00Z"))).toContain('yesterday; in the older messages above "today" was 2026-12-16 and "tomorrow" was 2026-12-17, which is today');
    expect(gapLine(clock("2026-12-08T18:00:00Z"))).toContain('"tomorrow" was 2026-12-09, both already over');
  });
});

describe("history", () => {
  const turns = [
    say("user", "yarın görüşmem var", "2026-12-08T18:00:00Z"),
    say("assistant", "bol şans", "2026-12-08T18:00:05Z"),
    say("user", "naber", "2026-12-17T16:30:00Z"),
  ];
  it("dates each sitting on the user's message only", () => {
    const marked = markSittings(turns, TZ).map((t) => t.content);
    expect(marked[0]).toMatch(/^\[sent Tuesday 2026-12-08, evening\] yarın/);
    expect(marked[1]).toBe("bol şans");
    expect(marked[2]).toContain('"tomorrow" was 2026-12-09, both already over');
  });
  it("is the same bytes whatever the time is now, so the cache holds", () => {
    const build = (at: Date) =>
      compilePrompt(buildRuntimeContext({ coach: "kai", message: "bugün ne yapsam bilemedim", locale: "tr", conversationTurns: turns, clock: { now: at, timezone: TZ, lastMessageAt: turns[2]!.at } }))
        .messages.map((m) => m.content).filter((c) => /BEGIN_[UA]_/.test(c) && !c.includes("kaios.turn:"));
    expect(build(now)).toEqual(build(new Date("2026-12-19T09:00:00Z")));
  });
  it("leaves undated history alone", () => {
    expect(markSittings([say("user", "selam")])[0]!.content).toBe("selam");
  });
});

describe("worn lines", () => {
  it("finds repeated openings and phrases", () => {
    const { openings, phrases } = wornLines([
      say("assistant", "Vay be kanka, süper. Ateşimi yakmaya hazırım."),
      say("assistant", "Vay be kanka! Yine ateşimi yakmaya hazırım."),
    ]);
    expect(openings).toEqual(["Vay be kanka"]);
    expect(phrases).toContain("Ateşimi yakmaya hazırım");
  });
  const turnFor = (replies: string[], message = "bugün işler çok yoğundu") =>
    compilePrompt(buildRuntimeContext({ coach: "kai", message, locale: "tr", conversationTurns: replies.flatMap((r) => [say("user", "x"), say("assistant", r)]) }))
      .messages.filter((m) => m.role === "user").at(-1)!.content;
  it("stops an emoji, a buddy word and a question that come every time", () => {
    const turn = turnFor(["Selam kanka 🐉", "Nasılsın kanka? 🐉"]);
    expect(turn).toContain("no emoji this time");
    expect(turn).toContain('leave out "kanka" this time');
    expect(turn).toContain("ends on a statement");
    expect(turnFor(["Selam", "İyi gitti"])).not.toContain("no emoji this time");
  });
  it("offers two messages now and then, never twice in a row", () => {
    expect(turnFor(["Selam", "İyi gitti"])).toContain("bubbles:");
    expect(turnFor(["Selam", "Oha!\n\nBunu beklemiyordum."])).not.toContain("bubbles:");
  });
  it("points at the history when they ask what it remembers", () => {
    expect(turnFor(["80x5 bastın"], "en son bench kaçtı hatırlıyor musun")).toContain("recall:");
  });
});

describe("thinking depth", () => {
  const effort = (coach: "kai" | "leo", lastMessageAt: string) =>
    buildRuntimeContext({ coach, message: "ordamısın", locale: "tr", clock: clock(lastMessageAt) }).turnEffort;
  it("is deeper only for the first message after a day away", () => {
    expect(effort("kai", "2026-12-08T18:00:00Z")).toBeUndefined();
    expect(effort("kai", "2026-12-17T20:30:00Z")).toBe("low");
    expect(effort("leo", "2026-12-08T18:00:00Z")).toBeUndefined();
  });
});
