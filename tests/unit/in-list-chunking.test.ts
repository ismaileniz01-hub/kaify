/**
 * K-045: `.in()` lists of 500–1000 UUIDs overflow the PostgREST URL. The
 * notifications cron then read "no settings" and fell back to defaults
 * (reminders on for users who turned them off); the retention purge failed to
 * delete anything. The fake client below rejects any `.in()` list longer than
 * the chunk size, the way the gateway rejects an over-long URL.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/logger", () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));
vi.mock("@/lib/cache", () => ({
  cacheGet: async () => null,
  cacheSet: async () => undefined,
  cacheDelete: async () => undefined,
}));
vi.mock("@/lib/services/cron-monitor.service", () => ({ recordCronRun: vi.fn() }));
const createdJobs: { userId: string; type: string }[] = [];
vi.mock("@/lib/services/notifications.service", () => ({
  createNotificationsBatch: async (jobs: { userId: string; type: string }[]) => {
    createdJobs.push(...jobs);
    return jobs.length;
  },
}));

type Row = Record<string, unknown>;
const tables = new Map<string, Row[]>();
const inLengths: number[] = [];
const deleted: string[] = [];

/** Minimal PostgREST-like builder over in-memory tables. */
function builder(table: string) {
  let rows = [...(tables.get(table) ?? [])];
  let failure: string | null = null;
  let isDelete = false;
  let limit = Infinity;
  const self = {
    select: () => self,
    insert: () => Promise.resolve({ data: null, error: null }),
    upsert: () => Promise.resolve({ data: null, error: null }),
    delete: () => {
      isDelete = true;
      return self;
    },
    order: (col: string) => {
      rows.sort((a, b) => String(a[col]).localeCompare(String(b[col])));
      return self;
    },
    limit: (n: number) => {
      limit = n;
      return self;
    },
    gt: (col: string, v: string) => {
      rows = rows.filter((r) => String(r[col]) > v);
      return self;
    },
    lt: (col: string, v: string) => {
      rows = rows.filter((r) => String(r[col]) < v);
      return self;
    },
    gte: () => self,
    lte: () => self,
    not: () => self,
    in: (col: string, list: string[]) => {
      inLengths.push(list.length);
      if (list.length > 100) failure = "414 Request-URI Too Large";
      const set = new Set(list);
      rows = rows.filter((r) => set.has(String(r[col])));
      return self;
    },
    then: (resolve: (v: unknown) => unknown) => {
      if (failure) return Promise.resolve({ data: null, error: { message: failure } }).then(resolve);
      if (isDelete) {
        const ids = new Set(rows.map((r) => String(r.id)));
        deleted.push(...ids);
        tables.set(table, (tables.get(table) ?? []).filter((r) => !ids.has(String(r.id))));
        return Promise.resolve({ data: null, error: null }).then(resolve);
      }
      return Promise.resolve({ data: rows.slice(0, limit), error: null }).then(resolve);
    },
  };
  return self;
}

vi.mock("@/lib/supabase/admin", () => ({
  createAdminSupabaseClient: () => ({ from: (t: string) => builder(t) }),
}));

import { GET } from "@/app/api/cron/notifications/route";
import { runRetentionPurge } from "@/lib/services/retention-purge.service";
import { NextRequest } from "next/server";

const uuid = (i: number) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;

beforeEach(() => {
  tables.clear();
  inLengths.length = 0;
  deleted.length = 0;
  createdJobs.length = 0;
  vi.stubEnv("CRON_SECRET", "cron-test-secret");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("K-045: chunked .in() lists", () => {
  it("notifications cron counts what earlier runs sent today toward the daily cap", async () => {
    // Sunday 19:00 UTC: a streak-risk hour.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-06T19:00:00Z"));
    tables.set("profiles", [{ id: uuid(1), timezone: "UTC" }, { id: uuid(2), timezone: "UTC" }]);
    tables.set(
      "user_settings",
      [uuid(1), uuid(2)].map((user_id) => ({
        user_id,
        water_reminder: false,
        workout_reminders: true,
        notify_weekly: false,
        notify_praise: false,
        quiet_hours_start: null,
        quiet_hours_end: null,
        daily_push_cap: 2,
      })),
    );
    tables.set(
      "user_streaks",
      [uuid(1), uuid(2)].map((user_id) => ({ user_id, current_streak: 5, last_check_in_date: "2026-12-05" })),
    );
    // User 1 already got 2 today; user 2 got 2 yesterday.
    tables.set("notifications", [
      { user_id: uuid(1), created_at: "2026-12-06T09:00:00Z" },
      { user_id: uuid(1), created_at: "2026-12-06T13:00:00Z" },
      { user_id: uuid(2), created_at: "2026-12-05T09:00:00Z" },
      { user_id: uuid(2), created_at: "2026-12-05T13:00:00Z" },
    ]);
    const res = await GET(
      new NextRequest("http://localhost/api/cron/notifications", {
        headers: { authorization: "Bearer cron-test-secret" },
      }),
    );
    expect(res.status).toBe(200);
    expect(createdJobs.map((j) => j.userId)).not.toContain(uuid(1));
    expect(createdJobs.map((j) => j.userId)).toContain(uuid(2));
  });

  it("notifications cron honours every user's settings across a full page", async () => {
    // Sunday 19:00 UTC: streak-risk and weekly-summary hours with defaults on.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-06T19:00:00Z"));
    const n = 250;
    tables.set(
      "profiles",
      Array.from({ length: n }, (_, i) => ({ id: uuid(i), timezone: "UTC" })),
    );
    tables.set(
      "user_settings",
      Array.from({ length: n }, (_, i) => ({
        user_id: uuid(i),
        water_reminder: false,
        workout_reminders: false,
        notify_weekly: false,
        notify_praise: false,
        quiet_hours_start: null,
        quiet_hours_end: null,
        daily_push_cap: 8,
      })),
    );
    tables.set(
      "user_streaks",
      Array.from({ length: n }, (_, i) => ({
        user_id: uuid(i),
        current_streak: 5,
        last_check_in_date: "2026-12-05",
      })),
    );

    const res = await GET(
      new NextRequest("http://localhost/api/cron/notifications", {
        headers: { authorization: "Bearer cron-test-secret" },
      }),
    );
    expect(res.status).toBe(200);
    expect(Math.max(...inLengths)).toBeLessThanOrEqual(100);
    // Everyone opted out: no reminder may be created.
    expect(createdJobs).toEqual([]);
  });

  it("retention purge deletes a full 500-row batch", async () => {
    tables.set(
      "chat_messages",
      Array.from({ length: 500 }, (_, i) => ({ id: uuid(i), created_at: "2000-01-01T00:00:00Z" })),
    );
    const result = await runRetentionPurge();
    expect(result.deleted.chat_messages).toBe(500);
    expect(Math.max(...inLengths)).toBeLessThanOrEqual(100);
  });
});
