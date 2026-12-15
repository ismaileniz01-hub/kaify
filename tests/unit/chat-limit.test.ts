import { describe, expect, it } from "vitest";
import { chatLimitOf, nextUtcMidnight } from "@/components/chat/ChatLimitNotice";
import { quotaResourceFromError } from "@/lib/i18n/api-error";
import { mapUsageStatus, type UsageStatusDTO } from "@/lib/types/domain.types";

const NOW = Date.parse("2026-12-15T12:00:00Z");
const RESET = "2027-01-09T00:00:00Z";
const usage = (percent: number, resetsAt = RESET): UsageStatusDTO => {
  const node = { used: percent * 10_000, limit: 1_000_000, remaining: 1_000_000 - percent * 10_000, percent, warning: null, resetsAt };
  return { tier: "essential", textTokens: node, mayaPhoto: node, leoPhoto: node } as UsageStatusDTO;
};

describe("what chat says about the allowance", () => {
  it("says nothing below 80% or without a plan", () => {
    expect(chatLimitOf(null, null, null, NOW)).toBeNull();
    expect(chatLimitOf(usage(79), null, null, NOW)).toBeNull();
    expect(chatLimitOf({ ...usage(100), tier: null }, null, null, NOW)).toBeNull();
  });

  it("gives a note at 80% and once more at 95%, until dismissed", () => {
    const at80 = chatLimitOf(usage(82), null, null, NOW);
    expect(at80).toMatchObject({ kind: "near", percent: 82 });
    const id = at80?.kind === "near" ? at80.id : "";
    expect(chatLimitOf(usage(90), null, id, NOW)).toBeNull();
    expect(chatLimitOf(usage(96), null, id, NOW)).toMatchObject({ kind: "near" });
    // Next month it may say it again.
    expect(chatLimitOf(usage(82, "2027-02-09T00:00:00Z"), null, id, NOW)).toMatchObject({ kind: "near" });
  });

  it("replaces the composer when no message fits, until the renewal", () => {
    expect(chatLimitOf(usage(99.96), null, null, NOW)).toEqual({ kind: "month", resetsAt: RESET });
    expect(chatLimitOf(usage(100, "2026-12-15T11:00:00Z"), null, null, NOW)).not.toMatchObject({ kind: "month" });
  });

  it("the daily limit rests until UTC midnight", () => {
    const midnight = nextUtcMidnight(new Date(NOW));
    expect(midnight).toBe("2026-12-16T00:00:00.000Z");
    expect(chatLimitOf(usage(10), midnight, null, NOW)).toEqual({ kind: "day", resetsAt: midnight });
    expect(chatLimitOf(usage(10), midnight, null, Date.parse(midnight))).toBeNull();
  });

  it("a daily limit refusal is recognised, not shown as 'no permission'", () => {
    expect(quotaResourceFromError({ code: "FORBIDDEN", details: { resource: "daily_ai_tokens" } })).toBe("daily_ai_tokens");
  });
});

describe("renewal dates", () => {
  const node = { used: 0, limit: 1, remaining: 1, percent: 0, warning: null };
  const raw = { tier: "pro" as const, text_tokens: node, maya_photo: node, leo_photo: node };

  it("uses the database's date when it sends one", () => {
    expect(mapUsageStatus({ ...raw, text_tokens: { ...node, resets_at: RESET } }).textTokens.resetsAt).toBe(RESET);
  });

  it("falls back to the calendar periods", () => {
    const dto = mapUsageStatus(raw);
    expect(new Date(dto.textTokens.resetsAt).getUTCDate()).toBe(1);
    expect(new Date(dto.leoPhoto.resetsAt).getUTCDay()).toBe(1);
    const hours = (Date.parse(dto.mayaPhoto.resetsAt) - Date.now()) / 3_600_000;
    expect(hours).toBeGreaterThan(0);
    expect(hours).toBeLessThanOrEqual(24);
  });
});
