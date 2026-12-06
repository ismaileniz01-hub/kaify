/** KVKK/GDPR export (whole and streamed) and account deletion. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase, filterValue } from "../helpers/fake-supabase";
import { USER_EXPORT_TABLES } from "@/lib/compliance/export-tables";

const db = createFakeSupabase();
const h = vi.hoisted(() => ({ events: [] as string[], order: [] as string[], purgeFails: false }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabaseClient: () => db.client }));
vi.mock("@/lib/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("@/lib/events/emit", () => ({ emitDomainEvent: (e: { type: string }) => h.events.push(e.type) }));
vi.mock("@/lib/cache/invalidate", () => ({
  purgeUserCaches: async () => {
    h.order.push("purge");
    if (h.purgeFails) throw new Error("redis down");
  },
}));
vi.mock("@/lib/services/billing-portal.service", () => ({
  cancelUserSubscriptionsImmediately: async () => void h.order.push("cancel"),
}));
vi.mock("@/lib/services/account-erasure.service", () => ({
  eraseResidualPersonalData: async (_id: string, email: string | null) => void h.order.push(`erase:${email}`),
}));

import {
  deleteUserAccount,
  exportUserData,
  logDataExport,
  streamUserDataExport,
} from "@/lib/services/account.service";

const firstTable = USER_EXPORT_TABLES[0]!.table;

beforeEach(() => {
  db.reset();
  h.events.length = 0;
  h.order.length = 0;
  h.purgeFails = false;
});

async function readStream(stream: ReadableStream<Uint8Array>): Promise<string> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let out = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return out;
    out += decoder.decode(value);
  }
}

describe("exportUserData", () => {
  it("needs a profile", async () => {
    await expect(exportUserData("u1")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("collects every export table, the auth email and referrals", async () => {
    db.setAuthUser("u1", "ada@example.com");
    db.queue("profiles:select", { data: { id: "u1" }, error: null });
    db.queue(`${firstTable}:select`, { data: [{ id: 1 }, { id: 2 }], error: null });
    db.queue("referrals:select", { data: [{ id: "r1" }], error: null });
    const out = await exportUserData("u1");
    expect(out).toMatchObject({ userId: "u1", authEmail: "ada@example.com", complete: true });
    expect(Object.keys(out.data)).toHaveLength(new Set(USER_EXPORT_TABLES.map((t) => t.table)).size);
    expect(out.data[firstTable]).toHaveLength(2);
    expect(out.referralsMade).toEqual([{ id: "r1" }]);

    await logDataExport("u1", out, { ipAddress: "1.2.3.4" });
    const log = db.callsTo("data_export_logs", "insert")[0]!;
    expect(log.payload).toMatchObject({ user_id: "u1", ip_address: "1.2.3.4", user_agent: null, row_count: Object.values(out.data).flat().length });
    expect(h.events).toEqual(["account.exported"]);
  });

  it("fails closed naming the tables it could not read", async () => {
    db.queue("profiles:select", { data: { id: "u1" }, error: null });
    db.queue(`${firstTable}:select`, { data: null, error: { message: "timeout" } });
    await expect(exportUserData("u1")).rejects.toMatchObject({
      code: "INTERNAL_ERROR",
      details: { failedTables: [firstTable] },
    });
  });

  it("still emits the audit event when the log insert fails", async () => {
    db.queue("data_export_logs:insert", { data: null, error: { message: "rls" } });
    await logDataExport("u1", { data: { a: [1] } } as never, {});
    expect(h.events).toEqual(["account.exported"]);
  });
});

describe("streamUserDataExport", () => {
  it("streams valid JSON ending with complete:true and logs the row count", async () => {
    db.setAuthUser("u1", null);
    db.queue("profiles:select", { data: { id: "u1" }, error: null });
    db.queue(`${firstTable}:select`, { data: [{ id: 1 }, { id: 2 }], error: null });
    const text = await readStream(streamUserDataExport("u1", { userAgent: "ua" }));
    const json = JSON.parse(text);
    expect(json).toMatchObject({ userId: "u1", authEmail: null, complete: true });
    expect(json.data[firstTable]).toEqual([{ id: 1 }, { id: 2 }]);
    expect(db.callsTo("data_export_logs", "insert")[0]!.payload).toMatchObject({ row_count: 2, user_agent: "ua" });
  });

  it("pages through large tables", async () => {
    db.queue("profiles:select", { data: { id: "u1" }, error: null });
    const page = Array.from({ length: 200 }, (_, i) => ({ id: i }));
    db.queue(`${firstTable}:select`, { data: page, error: null }, { data: [{ id: 200 }], error: null }, { data: [], error: null });
    const json = JSON.parse(await readStream(streamUserDataExport("u1", {})));
    expect(json.data[firstTable]).toHaveLength(201);
    const ranges = db.callsTo(firstTable, "select").map((c) => c.filters.find((f) => f[0] === "range")?.[1]);
    expect(ranges.slice(0, 2)).toEqual([0, 200]);
  });

  it("errors the stream without an audit log when a table fails", async () => {
    db.queue("profiles:select", { data: { id: "u1" }, error: null });
    db.queue(`${firstTable}:select`, { data: null, error: { message: "boom" } });
    await expect(readStream(streamUserDataExport("u1", {}))).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
    expect(db.callsTo("data_export_logs", "insert")).toHaveLength(0);
  });

  it("errors the stream when there is no profile", async () => {
    await expect(readStream(streamUserDataExport("u1", {}))).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("deleteUserAccount", () => {
  it("stops before any side effect when the preflight finds a blocker", async () => {
    db.queue("rpc:account_delete_preflight", { data: "fk_violation:payments", error: null });
    await expect(deleteUserAccount("u1")).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
    expect(h.order).toEqual([]);
    expect(db.authCalls).toEqual([]);
  });

  it("cancels billing, erases residual data, removes avatars, deletes the user, purges caches", async () => {
    db.setAuthUser("u1", "ada@example.com");
    db.queueStorage("avatars:list", { data: [{ name: "a.png" }, { name: "b.png" }], error: null });
    await deleteUserAccount("u1");
    expect(h.order).toEqual(["cancel", "erase:ada@example.com", "purge"]);
    const remove = db.storageCalls.find((c) => c.method === "remove")!;
    expect(remove.args[0]).toEqual(["u1/a.png", "u1/b.png"]);
    expect(db.authCalls.map((c) => c.method)).toEqual(["getUserById", "deleteUser"]);
    expect(h.events).toEqual(["account.deleted"]);
  });

  it("carries on when the preflight is missing, the email lookup fails or the purge fails", async () => {
    db.queue("rpc:account_delete_preflight", { data: null, error: { message: "function does not exist" } });
    db.failAuth("getUserById", "timeout");
    db.queueStorage("avatars:list", () => {
      throw new Error("storage down");
    });
    h.purgeFails = true;
    await deleteUserAccount("u1");
    expect(h.order).toEqual(["cancel", "erase:null", "purge"]);
    expect(h.events).toEqual(["account.deleted"]);
  });

  it("reports an auth delete failure", async () => {
    db.failAuth("deleteUser", "db error");
    await expect(deleteUserAccount("u1")).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
    expect(h.events).toEqual([]);
    expect(filterValue).toBeTypeOf("function");
  });
});
