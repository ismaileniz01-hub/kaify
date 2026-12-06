/**
 * A small in-memory stand-in for the Supabase client, for service tests.
 * Every query is recorded (table, operation, filters, payload) and answered
 * from results queued per "table:operation" (or "rpc:name"), first in first
 * out; with nothing queued, reads return no rows and writes succeed.
 *
 *   const db = createFakeSupabase();
 *   db.queue("profiles:select", { data: { id: "u1" }, error: null });
 *   vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabaseClient: () => db.client }));
 */

export type FakeResult = {
  data?: unknown;
  error?: { message: string; code?: string } | null;
  count?: number | null;
};

export type FakeCall = {
  table: string;
  op: "select" | "insert" | "update" | "upsert" | "delete" | "rpc";
  payload?: unknown;
  options?: unknown;
  columns?: string;
  filters: [string, ...unknown[]][];
  single: boolean;
};

type Responder = FakeResult | ((call: FakeCall) => FakeResult);

const FILTERS = [
  "eq",
  "neq",
  "gt",
  "gte",
  "lt",
  "lte",
  "in",
  "is",
  "not",
  "or",
  "and",
  "match",
  "filter",
  "like",
  "ilike",
  "contains",
  "containedBy",
  "overlaps",
  "textSearch",
  "order",
  "limit",
  "range",
  "returns",
  "abortSignal",
] as const;

export function createFakeSupabase() {
  const queues = new Map<string, Responder[]>();
  const calls: FakeCall[] = [];

  function resolve(call: FakeCall): FakeResult {
    const key = call.op === "rpc" ? `rpc:${call.table}` : `${call.table}:${call.op}`;
    const queue = queues.get(key);
    const next = queue && queue.length > 0 ? (queue.length > 1 ? queue.shift()! : queue[0]) : undefined;
    if (next !== undefined) return typeof next === "function" ? next(call) : next;
    if (call.op === "select" || call.op === "rpc") {
      return { data: call.single ? null : [], error: null, count: 0 };
    }
    return { data: null, error: null };
  }

  function builder(table: string) {
    const call: FakeCall = { table, op: "select", filters: [], single: false };
    let recorded = false;
    const record = () => {
      if (!recorded) {
        calls.push(call);
        recorded = true;
      }
    };
    const chain: Record<string, unknown> = {
      select(columns?: string, options?: unknown) {
        if (call.op === "select") {
          call.columns = columns;
          call.options = options;
        }
        return chain;
      },
      insert(payload: unknown, options?: unknown) {
        Object.assign(call, { op: "insert", payload, options });
        return chain;
      },
      update(payload: unknown, options?: unknown) {
        Object.assign(call, { op: "update", payload, options });
        return chain;
      },
      upsert(payload: unknown, options?: unknown) {
        Object.assign(call, { op: "upsert", payload, options });
        return chain;
      },
      delete(options?: unknown) {
        Object.assign(call, { op: "delete", options });
        return chain;
      },
      single() {
        call.single = true;
        return chain;
      },
      maybeSingle() {
        call.single = true;
        return chain;
      },
      then(onFulfilled: (value: FakeResult) => unknown, onRejected?: (reason: unknown) => unknown) {
        record();
        return Promise.resolve(resolve(call)).then(onFulfilled, onRejected);
      },
    };
    for (const name of FILTERS) {
      chain[name] = (...args: unknown[]) => {
        call.filters.push([name, ...args]);
        return chain;
      };
    }
    return chain;
  }

  const storageCalls: { bucket: string; method: string; args: unknown[] }[] = [];
  const storageResults = new Map<string, Responder[]>();

  const authUsers = new Map<string, { id: string; email: string | null }>();
  const authCalls: { method: string; args: unknown[] }[] = [];
  const authErrors = new Map<string, { message: string }>();
  const authResult = (method: string, data: unknown) => {
    const error = authErrors.get(method) ?? null;
    return { data: error ? { user: null } : data, error };
  };

  const client = {
    auth: {
      admin: {
        getUserById: async (id: string) => {
          authCalls.push({ method: "getUserById", args: [id] });
          return authResult("getUserById", { user: authUsers.get(id) ?? null });
        },
        deleteUser: async (id: string) => {
          authCalls.push({ method: "deleteUser", args: [id] });
          const result = authResult("deleteUser", { user: null });
          if (!result.error) authUsers.delete(id);
          return result;
        },
        updateUserById: async (id: string, attrs: unknown) => {
          authCalls.push({ method: "updateUserById", args: [id, attrs] });
          return authResult("updateUserById", { user: authUsers.get(id) ?? null });
        },
      },
    },
    from: (table: string) => builder(table),
    rpc: (name: string, params?: unknown) => {
      const call: FakeCall = { table: name, op: "rpc", payload: params, filters: [], single: false };
      calls.push(call);
      const rpcChain: Record<string, unknown> = {
        then(onFulfilled: (value: FakeResult) => unknown, onRejected?: (reason: unknown) => unknown) {
          return Promise.resolve(resolve(call)).then(onFulfilled, onRejected);
        },
        single: () => rpcChain,
        maybeSingle: () => rpcChain,
      };
      return rpcChain;
    },
    storage: {
      from: (bucket: string) =>
        new Proxy(
          {},
          {
            get: (_target, method: string) => async (...args: unknown[]) => {
              storageCalls.push({ bucket, method, args });
              const queue = storageResults.get(`${bucket}:${method}`);
              const next = queue && queue.length > 0 ? (queue.length > 1 ? queue.shift()! : queue[0]) : undefined;
              if (next === undefined) return { data: null, error: null };
              return typeof next === "function" ? next({ table: bucket, op: "select", filters: [], single: false }) : next;
            },
          },
        ),
    },
  };

  return {
    client,
    calls,
    storageCalls,
    authCalls,
    /** Make auth.admin.getUserById find this user. */
    setAuthUser(id: string, email: string | null) {
      authUsers.set(id, { id, email });
      return this;
    },
    /** Make one auth.admin method fail. */
    failAuth(method: "getUserById" | "deleteUser" | "updateUserById", message: string) {
      authErrors.set(method, { message });
      return this;
    },
    /** Queue a result for "table:op" or "rpc:name"; the last one queued repeats. */
    queue(key: string, ...results: Responder[]) {
      const list = queues.get(key) ?? [];
      list.push(...results);
      queues.set(key, list);
      return this;
    },
    queueStorage(key: string, ...results: Responder[]) {
      const list = storageResults.get(key) ?? [];
      list.push(...results);
      storageResults.set(key, list);
      return this;
    },
    /** Calls for one table (and operation). */
    callsTo(table: string, op?: FakeCall["op"]) {
      return calls.filter((c) => c.table === table && (!op || c.op === op));
    },
    reset() {
      queues.clear();
      storageResults.clear();
      calls.length = 0;
      storageCalls.length = 0;
      authUsers.clear();
      authErrors.clear();
      authCalls.length = 0;
    },
  };
}

export type FakeSupabase = ReturnType<typeof createFakeSupabase>;

/** The value a filter was given, e.g. filterValue(call, "eq", "user_id"). */
export function filterValue(call: FakeCall, name: string, column: string): unknown {
  const hit = call.filters.find((f) => f[0] === name && f[1] === column);
  return hit ? hit[2] : undefined;
}
