/**
 * The domain-event outbox: handlers run once per event, failures are retried
 * with a counter, and events that keep failing are dead-lettered so the
 * backlog cannot stall.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase, filterValue } from "../helpers/fake-supabase";

const db = createFakeSupabase();
const cache = vi.hoisted(() => ({ calls: [] as string[], fail: false }));

vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabaseClient: () => db.client }));
vi.mock("@/lib/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("@/lib/cache/invalidate", () => {
  const record = (name: string) => async (id: string) => {
    if (cache.fail) throw new Error("redis down");
    cache.calls.push(`${name}:${id}`);
  };
  return {
    invalidateHomeBundleCache: record("home"),
    invalidateLeaderboardRankCache: record("rank"),
    invalidateUserReadCaches: record("reads"),
    purgeUserCaches: record("purge"),
  };
});

import { getOutboxBacklog, processDomainEventOutbox } from "@/lib/services/outbox-processor.service";

const event = (id: string, type: string, extra: Record<string, unknown> = {}) => ({
  id,
  event_type: type,
  aggregate_id: `agg-${id}`,
  user_id: "u1",
  payload: {},
  occurred_at: "2026-12-01T00:00:00Z",
  attempt_count: 0,
  last_error: null,
  ...extra,
});

describe("domain event outbox", () => {
  beforeEach(() => {
    db.reset();
    cache.calls = [];
    cache.fail = false;
  });

  it("runs each handler, then marks the event processed", async () => {
    db.queue(
      "domain_events:select",
      {
        data: [
          event("e1", "check_in.completed"),
          event("e2", "market.purchased"),
          event("e3", "account.deleted", { user_id: null, aggregate_id: "gone-user" }),
          event("e4", "consent.granted"),
          event("e5", "something.unknown"),
        ],
        error: null,
      },
      { data: [], error: null },
    );
    const result = await processDomainEventOutbox();
    expect(result).toEqual({ processed: 5, failed: 0, deadLettered: 0, complete: true });
    expect(cache.calls).toEqual(["home:u1", "rank:u1", "reads:u1", "reads:u1", "purge:gone-user"]);
    const marks = db.callsTo("domain_events", "update");
    expect(marks).toHaveLength(5);
    expect(marks[0].payload).toMatchObject({ last_error: null });
    expect(filterValue(marks[0], "eq", "id")).toBe("e1");
    expect(marks[0].filters).toContainEqual(["is", "processed_at", null]);
  });

  it("a failing handler counts an attempt and keeps the event pending", async () => {
    cache.fail = true;
    db.queue("domain_events:select", { data: [event("e1", "market.purchased", { attempt_count: 2 })], error: null });
    const result = await processDomainEventOutbox();
    expect(result).toMatchObject({ processed: 0, failed: 1, deadLettered: 0 });
    const [retry] = db.callsTo("domain_events", "update");
    expect(retry.payload).toEqual({ attempt_count: 3, last_error: "redis down" });
  });

  it("an event that failed five times is dead-lettered without running its handler", async () => {
    db.queue("domain_events:select", {
      data: [event("e1", "check_in.completed", { attempt_count: 5, last_error: "boom" })],
      error: null,
    });
    const result = await processDomainEventOutbox();
    expect(result).toMatchObject({ processed: 0, failed: 0, deadLettered: 1 });
    expect(cache.calls).toEqual([]);
    expect(db.callsTo("domain_events", "update")[0].payload).toMatchObject({ last_error: "boom" });
  });

  it("a failed 'mark processed' write counts as a failure", async () => {
    db.queue("domain_events:select", { data: [event("e1", "consent.revoked")], error: null });
    db.queue("domain_events:update", { data: null, error: { message: "write failed" } });
    expect(await processDomainEventOutbox()).toMatchObject({ processed: 0, failed: 1 });
  });

  it("a read error is thrown to the cron", async () => {
    db.queue("domain_events:select", { data: null, error: { message: "db down" } });
    await expect(processDomainEventOutbox()).rejects.toMatchObject({ message: "db down" });
  });

  it("reports the backlog from the RPC", async () => {
    const oldest = new Date(Date.now() - 30 * 60_000).toISOString();
    db.queue("rpc:service_get_outbox_backlog", { data: { pending: 4, oldest_occurred_at: oldest, poison: 1 }, error: null });
    expect(await getOutboxBacklog()).toEqual({ pending: 4, oldestOccurredAt: oldest, poison: 1, oldestAgeMinutes: 30 });
  });

  it("falls back to reading pending rows when the RPC is missing", async () => {
    db.queue("rpc:service_get_outbox_backlog", { data: null, error: { message: "function does not exist" } });
    db.queue("domain_events:select", {
      data: [
        { id: "a", occurred_at: "2026-01-01T00:00:00Z", attempt_count: 5 },
        { id: "b", occurred_at: "2026-01-02T00:00:00Z", attempt_count: 0 },
      ],
      error: null,
    });
    const backlog = await getOutboxBacklog();
    expect(backlog).toMatchObject({ pending: 2, oldestOccurredAt: "2026-01-01T00:00:00Z", poison: 1 });
    expect(backlog.oldestAgeMinutes).toBeGreaterThan(0);
  });

  it("an empty backlog has no age", async () => {
    db.queue("rpc:service_get_outbox_backlog", { data: null, error: null });
    expect(await getOutboxBacklog()).toEqual({ pending: 0, oldestOccurredAt: null, poison: 0, oldestAgeMinutes: null });
  });
});
