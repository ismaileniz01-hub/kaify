/**
 * K-095: without Redis, a sealed native handoff ticket must work once, and the
 * in-memory rate limiter must not keep expired windows forever.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  consumeNativeHandoffTicket,
  issueNativeHandoffTicket,
} from "@/lib/auth/native-handoff-ticket";
import { checkRateLimit, memoryRateLimitSize } from "@/lib/rate-limit";

afterEach(() => {
  vi.useRealTimers();
});

describe("sealed native handoff ticket (no Redis)", () => {
  it("can be consumed once", async () => {
    const ticket = await issueNativeHandoffTicket({
      accessToken: "a".repeat(32),
      refreshToken: "r".repeat(16),
    });
    expect(ticket.startsWith("r.")).toBe(false);

    await expect(consumeNativeHandoffTicket(ticket)).resolves.toMatchObject({
      accessToken: "a".repeat(32),
    });
    await expect(consumeNativeHandoffTicket(ticket)).resolves.toBeNull();
  });
});

describe("memory rate limiter", () => {
  it("drops expired windows", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-03T10:00:00Z"));
    const window = { requests: 5, windowMs: 1000 };
    for (let i = 0; i < 600; i += 1) {
      await checkRateLimit(`k095:${i}`, window);
    }
    const before = memoryRateLimitSize();
    expect(before).toBeGreaterThanOrEqual(100);

    vi.setSystemTime(new Date("2026-12-03T10:05:00Z"));
    for (let i = 0; i < 600; i += 1) {
      await checkRateLimit(`k095-later:${i}`, window);
    }
    // The first 600 windows expired long ago and were swept.
    expect(memoryRateLimitSize()).toBeLessThan(before + 600);
    const stale = await checkRateLimit("k095:1", window);
    expect(stale.remaining).toBe(4);
  });
});
