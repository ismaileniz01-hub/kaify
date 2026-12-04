/**
 * K-043: a failed profile read used to look like "no allergies, no health
 * conditions" and the coach answered without them. The read now retries once
 * and then fails the request; analytics reads throw instead of returning
 * empty data.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/logger", () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

import { ApiError } from "@/lib/api/errors";
import { readSafetyProfile } from "@/lib/kaios/context/safety-profile";
import {
  AnalyticsReadError,
  readAnalyticsDailyRow,
  readUserTimezone,
} from "@/lib/repositories/analytics-read.repository";
import type { SupabaseClient } from "@supabase/supabase-js";

const DB_DOWN = { message: "canceling statement due to statement timeout", code: "57014" };

describe("readSafetyProfile (K-043)", () => {
  it("returns the row when the read works", async () => {
    const row = { allergies: "peanuts", health_conditions: "asthma" };
    await expect(readSafetyProfile("t", async () => ({ data: row, error: null }))).resolves.toEqual(row);
  });

  it("retries a transient failure once", async () => {
    const run = vi
      .fn()
      .mockResolvedValueOnce({ data: null, error: DB_DOWN })
      .mockResolvedValueOnce({ data: { allergies: "peanuts" }, error: null });
    await expect(readSafetyProfile("t", run)).resolves.toEqual({ allergies: "peanuts" });
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("fails the request instead of answering without allergies", async () => {
    const run = vi.fn().mockResolvedValue({ data: null, error: DB_DOWN });
    const err = await readSafetyProfile("t", run).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(503);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("a missing row is not an error", async () => {
    await expect(readSafetyProfile("t", async () => ({ data: null, error: null }))).resolves.toBeNull();
  });
});

function failingClient(): SupabaseClient {
  const chain: Record<string, unknown> = {};
  for (const m of ["from", "select", "eq", "gte", "lte", "lt", "not", "order", "limit"]) {
    chain[m] = () => chain;
  }
  chain.maybeSingle = async () => ({ data: null, error: DB_DOWN });
  chain.then = (resolve: (v: unknown) => unknown) => resolve({ data: null, error: DB_DOWN });
  return chain as unknown as SupabaseClient;
}

describe("analytics reads surface database errors (K-043)", () => {
  it("a failed day read throws instead of looking like an empty day", async () => {
    await expect(readAnalyticsDailyRow(failingClient(), "u", "2026-12-04")).rejects.toBeInstanceOf(
      AnalyticsReadError,
    );
  });

  it("a failed timezone read throws instead of silently using UTC", async () => {
    await expect(readUserTimezone(failingClient(), "u")).rejects.toBeInstanceOf(AnalyticsReadError);
  });
});
