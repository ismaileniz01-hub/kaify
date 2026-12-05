/**
 * K-069: account deletion left personal data behind — the email in the
 * Paddle/Creem customer mirrors, the user id (and name) in cost_alerts, the
 * Sender.net subscriber — and the account.deleted record failed the
 * domain_events FK, so the deletion left no trace.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  ops: [] as string[],
  failTable: null as string | null,
  events: [] as { type: string; aggregateId: string; userId?: string }[],
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/logger", () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));
vi.mock("@/lib/cache/invalidate", () => ({ purgeUserCaches: async () => undefined }));
vi.mock("@/lib/events/emit", () => ({
  emitDomainEvent: (e: { type: string; aggregateId: string; userId?: string }) => {
    h.events.push(e);
  },
}));
vi.mock("@/lib/services/billing-portal.service", () => ({
  cancelUserSubscriptionsImmediately: async () => undefined,
}));

function table(name: string) {
  let op = "";
  const self = {
    update: (v: Record<string, unknown>) => {
      op = `update ${name} ${JSON.stringify(v)}`;
      return self;
    },
    delete: () => {
      op = `delete ${name}`;
      return self;
    },
    eq: (col: string, val: string) => {
      op += ` where ${col}=${val}`;
      return self;
    },
    then: (resolve: (v: unknown) => unknown) => {
      h.ops.push(op);
      const error = h.failTable === name ? { message: "boom" } : null;
      return Promise.resolve({ data: null, error }).then(resolve);
    },
  };
  return self;
}

vi.mock("@/lib/supabase/admin", () => ({
  createAdminSupabaseClient: () => ({
    rpc: async () => ({ data: null, error: null }),
    from: (t: string) => table(t),
    storage: { from: () => ({ list: async () => ({ data: [] }), remove: async () => ({}) }) },
    auth: {
      admin: {
        getUserById: async () => ({ data: { user: { email: "gone@example.com" } }, error: null }),
        deleteUser: async () => {
          h.ops.push("deleteUser");
          return { error: null };
        },
      },
    },
  }),
}));

const USER = "40000000-0000-4000-8000-0000000000b2";
const fetchMock = vi.fn();

beforeEach(() => {
  h.ops = [];
  h.events = [];
  h.failTable = null;
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("SENDER_API_KEY", "test-sender-key");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("account deletion leaves no residual personal data (K-069)", () => {
  it("blanks billing-mirror emails and deletes the user's cost alerts before the auth delete", async () => {
    const { deleteUserAccount } = await import("@/lib/services/account.service");
    await deleteUserAccount(USER);
    const del = h.ops.indexOf("deleteUser");
    const expected = [
      `update paddle_customers {"email":""} where user_id=${USER}`,
      `update creem_customers {"email":""} where user_id=${USER}`,
      `delete cost_alerts where metadata->>userId=${USER}`,
    ];
    for (const op of expected) {
      expect(h.ops).toContain(op);
      expect(h.ops.indexOf(op)).toBeLessThan(del);
    }
  });

  it("removes the address from Sender.net", async () => {
    const { deleteUserAccount } = await import("@/lib/services/account.service");
    await deleteUserAccount(USER);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.sender.net/v2/subscribers");
    expect(init.method).toBe("DELETE");
    expect(JSON.parse(String(init.body))).toEqual({ subscribers: ["gone@example.com"] });
  });

  it("a failing cleanup step does not stop the deletion", async () => {
    h.failTable = "cost_alerts";
    fetchMock.mockResolvedValue(new Response("{}", { status: 500 }));
    const { eraseResidualPersonalData } = await import("@/lib/services/account-erasure.service");
    const failures = await eraseResidualPersonalData(USER, "gone@example.com");
    expect(failures.map((f) => f.step)).toEqual(["cost_alerts", "sender.net"]);
    const { deleteUserAccount } = await import("@/lib/services/account.service");
    await deleteUserAccount(USER);
    expect(h.ops).toContain("deleteUser");
  });

  it("records the deletion without a user_id FK to the deleted user", async () => {
    const { deleteUserAccount } = await import("@/lib/services/account.service");
    await deleteUserAccount(USER);
    expect(h.events).toEqual([
      expect.objectContaining({ type: "account.deleted", aggregateId: USER, userId: undefined }),
    ]);
  });

  it("cost alerts no longer carry the display name", () => {
    const src = readFileSync(join(process.cwd(), "app/api/cron/cost-check/route.ts"), "utf8");
    expect(src).not.toMatch(/\$\{user\.display_name\}/);
  });
});
