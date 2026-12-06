import { describe, expect, it, vi } from "vitest";
import { registryTableNames } from "./schema-registry";
import { RETENTION_REGISTRY, retentionTableNames } from "./retention-registry";

function emptyQuery(): Record<string, unknown> {
  const self: Record<string, unknown> = {};
  for (const name of ["select", "eq", "in", "is", "lt", "lte", "gt", "gte", "not", "or", "order", "limit", "delete", "update", "insert"]) {
    self[name] = () => self;
  }
  self.single = async () => ({ data: null, error: null });
  self.maybeSingle = self.single;
  self.then = (resolve: (value: unknown) => unknown) => resolve({ data: [], error: null, count: 0 });
  return self;
}

vi.mock("@/lib/supabase/admin", () => ({
  createAdminSupabaseClient: () => ({ from: () => emptyQuery(), rpc: async () => ({ data: null, error: null }) }),
}));
vi.mock("@/lib/cache", () => ({
  cacheGet: async () => null,
  cacheSet: async () => undefined,
  cacheDelete: async () => undefined,
}));
vi.mock("@/lib/services/notifications.service", () => ({ createNotificationsBatch: async () => undefined }));

describe("retention completeness", () => {
  it("every schema-registry table has a retention decision", () => {
    const schema = registryTableNames();
    const retention = retentionTableNames();
    expect(retention).toEqual(schema);
  });

  // K-105: the registry said three tables were never purged after K-068
  // started purging them. K-053: this runs the purge job (against an empty
  // database) instead of grepping its source for table names.
  it("tables marked purged are exactly the tables the purge job processes", async () => {
    const { runRetentionPurge } = await import("@/lib/services/retention-purge.service");
    const result = await runRetentionPurge();
    const processed = Object.keys(result.deleted).sort();
    const purged = RETENTION_REGISTRY.filter((entry) => entry.purged).map((entry) => entry.table).sort();
    expect(result.complete).toBe(true);
    expect(processed.length).toBeGreaterThan(10);
    expect(purged).toEqual(processed);
  });
});
