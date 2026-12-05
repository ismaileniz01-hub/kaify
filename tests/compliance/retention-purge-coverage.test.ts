/**
 * K-068: the published policy keeps health metrics for 36 months, but workout
 * history and meal-scan corrections were never purged; and a failed select or
 * delete ended that table's purge silently while the run was recorded "ok".
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/logger", () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));
vi.mock("@/lib/cache", () => ({
  cacheGet: async () => null,
  cacheSet: async () => undefined,
  cacheDelete: async () => undefined,
}));
vi.mock("@/lib/services/notifications.service", () => ({
  createNotificationsBatch: async () => 0,
}));
const recordCronRun = vi.hoisted(() => vi.fn());
vi.mock("@/lib/services/cron-monitor.service", () => ({ recordCronRun }));
vi.mock("@/lib/api/route-handler", () => ({
  defineCronRoute: (_path: string, fn: () => Promise<unknown>) => fn,
}));

type Row = Record<string, unknown>;
const tables = new Map<string, Row[]>();
const failSelect = new Set<string>();

function builder(table: string) {
  let rows = [...(tables.get(table) ?? [])];
  let isDelete = false;
  let isInsert = false;
  let limit = Infinity;
  const self = {
    select: () => self,
    insert: () => {
      isInsert = true;
      return self;
    },
    delete: () => {
      isDelete = true;
      return self;
    },
    order: () => self,
    limit: (n: number) => {
      limit = n;
      return self;
    },
    lt: (col: string, v: string) => {
      rows = rows.filter((r) => String(r[col]) < v);
      return self;
    },
    gt: () => self,
    gte: () => self,
    not: () => self,
    eq: (col: string, v: string) => {
      rows = rows.filter((r) => String(r[col]) === v);
      return self;
    },
    in: (col: string, list: string[]) => {
      const set = new Set(list);
      rows = rows.filter((r) => set.has(String(r[col])));
      return self;
    },
    then: (resolve: (v: unknown) => unknown) => {
      if (isInsert) return Promise.resolve({ data: null, error: null }).then(resolve);
      if (!isDelete && failSelect.has(table)) {
        return Promise.resolve({ data: null, error: { message: "permission denied" } }).then(resolve);
      }
      if (isDelete) {
        const gone = new Set(rows);
        tables.set(table, (tables.get(table) ?? []).filter((r) => !gone.has(r)));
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

const OLD_DATE = "2020-01-01";
const OLD_TS = "2020-01-01T00:00:00.000Z";
const NEW_DATE = new Date().toISOString().slice(0, 10);
const NEW_TS = new Date().toISOString();

beforeEach(() => {
  tables.clear();
  failSelect.clear();
  recordCronRun.mockReset();
  tables.set("workout_sessions", [
    { id: "s-old", session_date: OLD_DATE },
    { id: "s-new", session_date: NEW_DATE },
  ]);
  tables.set("workout_plans", [
    { id: "p-old-done", updated_at: OLD_TS, status: "completed" },
    { id: "p-old-active", updated_at: OLD_TS, status: "active" },
    { id: "p-new-done", updated_at: NEW_TS, status: "completed" },
  ]);
  tables.set("scan_corrections", [
    { id: "c-old", created_at: OLD_TS },
    { id: "c-new", created_at: NEW_TS },
  ]);
});

const ids = (t: string) => (tables.get(t) ?? []).map((r) => r.id);

describe("retention purge covers the published health-metric schedule (K-068)", () => {
  it("purges old workout sessions, finished plans and scan corrections only", async () => {
    const { runRetentionPurge } = await import("@/lib/services/retention-purge.service");
    const result = await runRetentionPurge();
    expect(ids("workout_sessions")).toEqual(["s-new"]);
    expect(ids("workout_plans")).toEqual(["p-old-active", "p-new-done"]);
    expect(ids("scan_corrections")).toEqual(["c-new"]);
    expect(result.errors).toEqual([]);
  });

  it("reports a table it could not read instead of skipping it silently", async () => {
    failSelect.add("scan_corrections");
    const { runRetentionPurge } = await import("@/lib/services/retention-purge.service");
    const result = await runRetentionPurge();
    expect(result.errors).toContainEqual({
      table: "scan_corrections",
      stage: "select",
      message: "permission denied",
    });
    // Other tables are still purged.
    expect(ids("workout_sessions")).toEqual(["s-new"]);
  });

  it("the cron records the run as an error when a table failed", async () => {
    failSelect.add("workout_sessions");
    const { GET } = (await import("@/app/api/cron/retention-purge/route")) as unknown as {
      GET: () => Promise<unknown>;
    };
    await GET();
    expect(recordCronRun).toHaveBeenCalledWith(
      "retention-purge",
      "error",
      expect.objectContaining({ errors: [expect.objectContaining({ table: "workout_sessions" })] }),
    );
  });
});
