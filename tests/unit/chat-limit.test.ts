import { describe, expect, it } from "vitest";
import { chatLimitOf } from "@/components/chat/ChatLimitNotice";
import { quotaResourceFromError } from "@/lib/i18n/api-error";
import { mapUsageStatus, type UsageStatusDTO } from "@/lib/types/domain.types";

const NOW = Date.parse("2026-12-15T12:00:00Z");
const RESET = "2027-01-09T00:00:00Z";
const WEEK_RESET = "2026-12-21T00:00:00Z";
const DAY_RESET = "2026-12-16T00:00:00Z";
const node = (percent: number, resetsAt: string, limit = 1_000_000) => ({
  used: (percent * limit) / 100,
  limit,
  remaining: Math.max(limit - (percent * limit) / 100, 0),
  percent,
  warning: null,
  resetsAt,
});
const usage = (
  month: number,
  { resetsAt = RESET, week, day }: { resetsAt?: string; week?: number; day?: number } = {},
) =>
  ({
    tier: "essential",
    textTokens: node(month, resetsAt),
    textWeek: week === undefined ? null : node(week, WEEK_RESET, 250_000),
    textDay: day === undefined ? null : node(day, DAY_RESET, 35_714),
  }) as UsageStatusDTO;
const idOf = (limit: ReturnType<typeof chatLimitOf>) => (limit && "id" in limit ? limit.id : "");

describe("what chat says about the allowance", () => {
  it("says nothing below 80% or without a plan", () => {
    expect(chatLimitOf(null, [], NOW)).toBeNull();
    expect(chatLimitOf(usage(79, { week: 79, day: 99 }), [], NOW)).toBeNull();
    expect(chatLimitOf({ ...usage(100), tier: null }, [], NOW)).toBeNull();
  });

  it("gives a note at 80% and once more at 95%, until dismissed", () => {
    const at80 = chatLimitOf(usage(82), [], NOW);
    expect(at80).toMatchObject({ kind: "near", period: "month", percent: 82 });
    const seen = [idOf(at80)];
    expect(chatLimitOf(usage(90), seen, NOW)).toBeNull();
    expect(chatLimitOf(usage(96), seen, NOW)).toMatchObject({ kind: "near" });
    // Next month it may say it again.
    expect(chatLimitOf(usage(82, { resetsAt: "2027-02-09T00:00:00Z" }), seen, NOW)).toMatchObject({ kind: "near" });
    // The week has a note of its own.
    expect(chatLimitOf(usage(82, { week: 85 }), seen, NOW)).toMatchObject({ kind: "near", period: "week", percent: 85 });
  });

  it("replaces the composer when no message fits, until the renewal", () => {
    expect(chatLimitOf(usage(99.96), [], NOW)).toEqual({ kind: "full", period: "month", resetsAt: RESET });
    expect(chatLimitOf(usage(100, { resetsAt: "2026-12-15T11:00:00Z" }), [], NOW)).toBeNull();
  });

  it("a used-up week rests until Monday, or until the month renews if that is later", () => {
    expect(chatLimitOf(usage(40, { week: 100 }), [], NOW)).toEqual({ kind: "full", period: "week", resetsAt: WEEK_RESET });
    expect(chatLimitOf(usage(40, { week: 100 }), [], Date.parse(WEEK_RESET))).toBeNull();
    expect(chatLimitOf(usage(100, { week: 100 }), [], NOW)).toMatchObject({ period: "month" });
  });

  it("past today's share: one small note a day, never a stop", () => {
    const note = chatLimitOf(usage(10, { week: 40, day: 101 }), [], NOW);
    expect(note).toMatchObject({ kind: "pace" });
    expect(chatLimitOf(usage(10, { week: 70, day: 400 }), [], NOW)).toMatchObject({ kind: "pace" });
    expect(chatLimitOf(usage(10, { week: 70, day: 400 }), [idOf(note)], NOW)).toBeNull();
    // Yesterday's count says nothing about today.
    expect(chatLimitOf(usage(10, { week: 40, day: 101 }), [], Date.parse(DAY_RESET))).toBeNull();
  });

  it("a refusal names the week when the week ran out", () => {
    const refused = (period?: string) =>
      quotaResourceFromError({ code: "QUOTA_EXCEEDED", details: { resource: "text_tokens", period } });
    expect(refused("week")).toBe("week_tokens");
    expect(refused("month")).toBe("text_tokens");
    expect(refused()).toBe("text_tokens");
  });
});

describe("renewal dates", () => {
  const node = { used: 0, limit: 1, remaining: 1, percent: 0, warning: null };
  const raw = { tier: "pro" as const, text_tokens: node, maya_photo: node, leo_photo: node };

  it("uses the database's date when it sends one", () => {
    expect(mapUsageStatus({ ...raw, text_tokens: { ...node, resets_at: RESET } }).textTokens.resetsAt).toBe(RESET);
  });

  it("has no week or day until the database counts them", () => {
    expect(mapUsageStatus(raw)).toMatchObject({ textWeek: null, textDay: null });
    const dto = mapUsageStatus({ ...raw, text_week: node, text_day: { ...node, resets_at: RESET } });
    expect(new Date(dto.textWeek!.resetsAt).getUTCDay()).toBe(1);
    expect(dto.textDay!.resetsAt).toBe(RESET);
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
