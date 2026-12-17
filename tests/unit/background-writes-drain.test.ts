/**
 * K-099: outbox, usage-ledger and analytics writes were `void promise`. On a
 * deploy (SIGTERM) Next waits for open requests and for work registered with
 * `after()`, but not for loose promises, so in-flight writes were lost. Each
 * background write must now be registered with `after()`.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const registered: Promise<unknown>[] = [];
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (task: Promise<unknown>) => {
    registered.push(task);
  },
}));
vi.mock("@/lib/logger", () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));
const inserts: string[] = [];
const client = {
  from: (table: string) => ({
    insert: async () => {
      inserts.push(table);
      return { error: null };
    },
    upsert: async () => {
      inserts.push(table);
      return { error: null };
    },
  }),
  rpc: async (name: string) => {
    inserts.push(`rpc:${name}`);
    return { data: null, error: null };
  },
};
vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabaseClient: () => client }));

import { emitDomainEvent } from "@/lib/events/emit";
import { recordAiUsage } from "@/lib/ai/usage-ledger";

beforeEach(() => {
  registered.length = 0;
  inserts.length = 0;
});

describe("K-099: background writes survive a graceful shutdown", () => {
  it("the outbox insert is registered with after() and completes", async () => {
    emitDomainEvent({
      type: "check_in.completed",
      aggregateId: "a-1",
      userId: "u-1",
      payload: {},
      occurredAt: new Date().toISOString(),
    } as unknown as Parameters<typeof emitDomainEvent>[0]);
    expect(registered).toHaveLength(1);
    await Promise.all(registered);
    expect(inserts).toContain("domain_events");
  });

  it("the AI usage ledger write is registered with after()", async () => {
    recordAiUsage({
      provider: "anthropic",
      context: { userId: "u-1", operation: "chat" },
      usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
    });
    expect(registered).toHaveLength(1);
    await Promise.all(registered);
  });

  it("a failed write does not reject the registered promise", async () => {
    const original = client.from;
    client.from = () => ({
      insert: async () => ({ error: { message: "db down" } }),
      upsert: async () => ({ error: { message: "db down" } }),
    }) as unknown as ReturnType<typeof original>;
    emitDomainEvent({
      type: "check_in.completed",
      aggregateId: "a-2",
      payload: {},
      occurredAt: new Date().toISOString(),
    } as unknown as Parameters<typeof emitDomainEvent>[0]);
    client.from = original;
    await expect(Promise.all(registered)).resolves.toBeDefined();
  });
});
