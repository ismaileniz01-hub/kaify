/**
 * Prompt cache: Claude reads back the first system turn at a tenth of the
 * price, but only when its bytes match an earlier request. Anything that
 * changes per request (canary, user data, phase, locale directive) must sit
 * after it, or every call pays a cache write and never reads.
 */
import { describe, expect, it } from "vitest";
import { buildSynthesisMessages } from "@/lib/ai/personas";
import { toClaudeRequest } from "@/lib/ai/claude.client";
import { buildRuntimeContext } from "@/lib/kaios/context/builder";
import { compilePrompt } from "@/lib/kaios/compiler/prompt";
import { buildCouncilSystem } from "@/lib/kaios/council/turns";
import { estimateTextTokens } from "@/lib/kaios/telemetry/tokens";
import { historyWindowStart } from "@/lib/services/chat-reply-context";
import type { ChatTurn } from "@/lib/ai/types";

/** Claude Haiku 5.5 does not cache a shorter prefix. */
const MIN_CACHEABLE_TOKENS = 512;

/**
 * Coach chat may add one more cached system block after the shared prefix:
 * the per-user block (stable USER_CONTEXT + long-term memory).
 */
function cachedPrefix(req: ReturnType<typeof toClaudeRequest>, perUserBlock = false): string {
  const [first, ...rest] = req.system ?? [];
  expect(first?.cache_control).toEqual({ type: "ephemeral" });
  rest.forEach((block, i) => {
    if (perUserBlock && i === 0) return;
    expect(block.cache_control).toBeUndefined();
  });
  return first!.text;
}

describe("photo comment (synthesis) prefix", () => {
  const analysis = {
    visible_foods: ["rice"],
    food_analysis: { calories: 500, protein: 20, carb: 60, fat: 12 },
    scores: {},
    overall_score: 0,
  } as never;

  it.each(["maya", "leo"] as const)("%s: same cached prefix on every call, canary after it", (persona) => {
    const a = buildSynthesisMessages({ persona, locale: "tr", analysis, drift: [], userState: "calorie_goal: 2100" });
    const b = buildSynthesisMessages({ persona, locale: "tr", analysis, drift: [], userNote: "aksam yemegi" });
    expect(a.canary).not.toBe(b.canary);
    const prefixA = cachedPrefix(toClaudeRequest(a.messages));
    const prefixB = cachedPrefix(toClaudeRequest(b.messages));
    expect(prefixA).toBe(prefixB);
    expect(prefixA).not.toContain(a.canary);
    expect(estimateTextTokens(prefixA)).toBeGreaterThan(MIN_CACHEABLE_TOKENS);
    // The canary still reaches the model as a system instruction.
    const system = toClaudeRequest(a.messages).system!.map((s) => s.text).join("\n");
    expect(system).toContain(a.canary);
  });
});

describe("coach chat prefix", () => {
  it.each(["alex", "maya", "leo", "kai"] as const)("%s: same cached prefix across users and messages", (coach) => {
    const one = compilePrompt(
      buildRuntimeContext({
        coach,
        locale: "tr",
        message: "bugun ne yiyeyim?",
        userState: "calorie_goal: 2213",
        memoryItems: ["likes running"],
        conversationTurns: [
          { role: "user", content: "selam" },
          { role: "assistant", content: "selam!" },
        ],
      } as never),
    );
    const two = compilePrompt(
      buildRuntimeContext({ coach, locale: "tr", message: "antrenman programi yapar misin" } as never),
    );
    const prefix = cachedPrefix(toClaudeRequest(one.messages), true);
    expect(cachedPrefix(toClaudeRequest(two.messages), true)).toBe(prefix);
    expect(prefix).not.toContain(one.canary);
    expect(prefix).not.toContain("2213");
    expect(estimateTextTokens(prefix)).toBeGreaterThan(MIN_CACHEABLE_TOKENS);
  });
});

describe("team meeting prefix", () => {
  it("is the same for every phase and locale; the rest follows it", () => {
    const [openTr, turnOpenTr] = buildCouncilSystem("opening", "tr");
    const [continueEn, turnContinueEn] = buildCouncilSystem("continue", "en");
    const [reviewEn, turnReviewEn] = buildCouncilSystem("review", "en");
    expect(openTr).toBe(continueEn);
    expect(openTr).toBe(reviewEn);
    expect(turnReviewEn).toContain("REVIEW");
    expect(turnOpenTr).toContain("OPENING");
    expect(turnContinueEn).toContain("CONTINUE");
    expect(turnOpenTr).toContain("Return ONLY JSON");
    expect(estimateTextTokens(openTr)).toBeGreaterThan(MIN_CACHEABLE_TOKENS);
    const prefix = cachedPrefix(
      toClaudeRequest([
        { role: "system", content: openTr },
        { role: "system", content: turnOpenTr },
        { role: "user", content: "hi" },
      ]),
    );
    expect(prefix).toBe(openTr);
  });
});

describe("coach chat history cache", () => {
  const conversation: ChatTurn[] = Array.from({ length: 60 }, (_, i) => ({
    role: i % 2 === 0 ? "user" : "assistant",
    content: i % 2 === 0 ? `user message number ${i}, about my training` : `coach reply number ${i}`,
  }));

  /** What fetchRecentTurns hands the compiler once `total` messages exist. */
  const historyAt = (total: number) =>
    conversation.slice(historyWindowStart(total, 16, 8), total);

  const requestAt = (total: number) =>
    toClaudeRequest(
      compilePrompt(
        buildRuntimeContext({
          coach: "maya",
          locale: "tr",
          message: "bugun aksam ne yiyeyim, protein lazim",
          userState: `calorie_goal: 2213; eaten_today: ${total * 10}`,
          memoryItems: ["likes fish"],
          conversationTurns: historyAt(total),
        } as never),
      ).messages,
    );

  it("the window start moves only every 8 messages, keeping 16 to 23", () => {
    const starts = [16, 18, 20, 22, 24, 26, 30, 31, 32].map((t) => historyWindowStart(t, 16, 8));
    expect(starts).toEqual([0, 0, 0, 0, 8, 8, 8, 8, 16]);
    for (let total = 0; total <= 60; total += 1) {
      const kept = total - historyWindowStart(total, 16, 8);
      expect(kept).toBe(Math.min(total, kept));
      if (total >= 16) expect(kept).toBeGreaterThanOrEqual(16);
      expect(kept).toBeLessThanOrEqual(23);
    }
  });

  it("the next exchange starts with this request's whole cached history", () => {
    const now = requestAt(18);
    const next = requestAt(20);
    const marked = now.messages.findIndex(
      (m) => Array.isArray(m.content) && m.content.some((b) => "cache_control" in b && b.cache_control),
    );
    expect(marked).toBeGreaterThan(0);
    // Everything up to and including the breakpoint, minus the marker itself.
    const strip = (m: (typeof now.messages)[number]) =>
      Array.isArray(m.content) ? m.content.map((b) => ("text" in b ? b.text : "")).join("") : m.content;
    for (let i = 0; i <= marked; i += 1) {
      expect(strip(next.messages[i]!)).toBe(strip(now.messages[i]!));
      expect(next.messages[i]!.role).toBe(now.messages[i]!.role);
    }
    // Per-turn state rides after the user's message, never in the cached part.
    const last = now.messages.at(-1)!;
    expect(last.role).toBe("system");
    expect(JSON.stringify(now.messages.slice(0, marked + 1))).not.toContain("eaten_today");
    expect(JSON.stringify(last)).toContain("eaten_today");
    expect(now.system!.map((b) => b.text).join("")).not.toContain("eaten_today");
  });
});

describe("light turns", () => {
  const light = (message: string, extra: Record<string, unknown> = {}) =>
    buildRuntimeContext({ coach: "kai", locale: "tr", message, ...extra } as never).lightTurn;

  it("bare greetings and thank-yous run at low effort", () => {
    expect(light("selam")).toBe(true);
    expect(light("teşekkürler")).toBe(true);
    expect(light("çok sağol hocam 🙏")).toBe(true);
    expect(light("thanks a lot!")).toBe(true);
  });

  it("anything with substance, a yes to a proposal, or safety state keeps the full effort", () => {
    expect(light("bugun ne yiyeyim?")).toBe(false);
    expect(light("teşekkürler, yarın için program yapar mısın?")).toBe(false);
    expect(
      light("evet", {
        conversationTurns: [
          { role: "user", content: "spora gidesim yok" },
          { role: "assistant", content: "20 dakikalık kısa bir program yapayım mı?" },
        ],
      }),
    ).toBe(false);
    expect(light("selam", { userState: "allergies: peanuts" })).toBe(false);
  });
});
