/** lib/cache.ts against an in-memory stand-in for the Upstash REST API. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

import * as cache from "@/lib/cache";

type Cmd = (string | number)[];
const store = new Map<string, string>();
const commands: Cmd[] = [];
let mode: "ok" | "http500" | "throw" | "error-json" = "ok";
let noGetDel = false;

function run(cmd: Cmd): unknown {
  const [op, ...args] = cmd.map(String);
  switch (op) {
    case "GET":
      return store.get(args[0]!) ?? null;
    case "SET": {
      if (args.includes("NX") && store.has(args[0]!)) return null;
      store.set(args[0]!, args[1]!);
      return "OK";
    }
    case "INCR": {
      const n = Number(store.get(args[0]!) ?? 0) + 1;
      store.set(args[0]!, String(n));
      return n;
    }
    case "EXPIRE":
      return 1;
    case "DEL": {
      let n = 0;
      for (const k of args) if (store.delete(k)) n += 1;
      return n;
    }
    case "GETDEL": {
      if (noGetDel) throw new Error("unknown command");
      const v = store.get(args[0]!) ?? null;
      store.delete(args[0]!);
      return v;
    }
    case "SCAN": {
      const prefix = args[2]!.replace(/\*$/, "");
      const keys = [...store.keys()].filter((k) => k.startsWith(prefix));
      return args[0] === "0" ? ["7", keys.slice(0, 1)] : ["0", keys];
    }
    default:
      throw new Error(`unexpected ${op}`);
  }
}

beforeEach(() => {
  store.clear();
  commands.length = 0;
  mode = "ok";
  noGetDel = false;
  process.env.UPSTASH_REDIS_REST_URL = "https://redis.test";
  process.env.UPSTASH_REDIS_REST_TOKEN = "token";
  vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
    const cmd = JSON.parse(init.body) as Cmd;
    commands.push(cmd);
    if (mode === "throw") throw new Error("network down");
    if (mode === "http500") return new Response("", { status: 500 });
    if (mode === "error-json") return Response.json({ error: "ERR" });
    try {
      return Response.json({ result: run(cmd) });
    } catch (error) {
      return new Response(String(error), { status: 400 });
    }
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
});

describe("cache with Redis configured", () => {
  it("round-trips values and reports SET acknowledgement", async () => {
    expect(cache.isCacheConfigured()).toBe(true);
    expect(await cache.cacheSet("k", { a: 1 }, 60)).toBe(true);
    expect(await cache.cacheGet("k")).toEqual({ a: 1 });
    expect(await cache.cacheGet("missing")).toBeNull();
    await cache.cacheDelete("k");
    expect(await cache.cacheGet("k")).toBeNull();
  });

  it("SET NX acquires once and tells an outage apart from a held lock", async () => {
    expect(await cache.cacheSetNx("lock", 1, 10)).toBe(true);
    expect(await cache.cacheSetNx("lock", 1, 10)).toBe(false);
    expect(await cache.cacheSetNxStatus("lock2", 1, 10)).toBe("acquired");
    expect(await cache.cacheSetNxStatus("lock2", 1, 10)).toBe("taken");
    mode = "error-json";
    expect(await cache.cacheSetNxStatus("lock3", 1, 10)).toBe("unavailable");
    mode = "http500";
    expect(await cache.cacheSetNxStatus("lock3", 1, 10)).toBe("unavailable");
    mode = "throw";
    expect(await cache.cacheSetNxStatus("lock3", 1, 10)).toBe("unavailable");
    expect(await cache.cacheSetNx("lock3", 1, 10)).toBe(false);
  });

  it("increments with a TTL refresh", async () => {
    expect(await cache.cacheIncr("n", 30)).toBe(1);
    expect(await cache.cacheIncr("n", 30)).toBe(2);
    expect(commands.filter((c) => c[0] === "EXPIRE")).toHaveLength(2);
    mode = "throw";
    expect(await cache.cacheIncr("n", 30)).toBeNull();
  });

  it("takes a value once, with a GET+DEL fallback for old Redis", async () => {
    await cache.cacheSet("t", "v", 60);
    expect(await cache.cacheTake("t")).toBe("v");
    expect(await cache.cacheTake("t")).toBeNull();
    noGetDel = true;
    await cache.cacheSet("t", "w", 60);
    expect(await cache.cacheTake("t")).toBe("w");
    expect(store.has("t")).toBe(false);
  });

  it("deletes keys by pattern across SCAN pages", async () => {
    for (const k of ["user:1:a", "user:1:b", "user:1:c", "other"]) store.set(k, "1");
    expect(await cache.cacheDeleteByPattern("user:1:*")).toBe(3);
    expect([...store.keys()]).toEqual(["other"]);
    mode = "throw";
    expect(await cache.cacheDeleteByPattern("x*")).toBe(0);
  });

  it("fails open when Redis errors", async () => {
    mode = "throw";
    expect(await cache.cacheGet("k")).toBeNull();
    expect(await cache.cacheSet("k", 1, 5)).toBe(false);
    await expect(cache.cacheDelete("k")).resolves.toBeUndefined();
    expect(await cache.cacheTake("k")).toBeNull();
    mode = "http500";
    expect(await cache.cacheGet("k")).toBeNull();
  });

  it("read-through caches, shares concurrent misses and never caches errors", async () => {
    let calls = 0;
    const producer = async () => {
      calls += 1;
      return { n: calls };
    };
    const [a, b] = await Promise.all([cache.cached("rt", 60, producer), cache.cached("rt", 60, producer)]);
    expect(a).toEqual({ n: 1 });
    expect(b).toEqual({ n: 1 });
    expect(await cache.cached("rt", 60, producer)).toEqual({ n: 1 });
    expect(calls).toBe(1);
    await expect(cache.cached("bad", 60, async () => Promise.reject(new Error("db")))).rejects.toThrow("db");
    expect(store.has("bad")).toBe(false);
  });

  it("serves the stale copy when the producer fails", async () => {
    expect(await cache.cachedWithStale("s", 1, 100, async () => "fresh")).toBe("fresh");
    expect(store.get(cache.staleCompanionKey("s"))).toBe(JSON.stringify("fresh"));
    store.delete("s");
    expect(await cache.cachedWithStale("s", 1, 100, async () => Promise.reject(new Error("db")))).toBe("fresh");
    store.clear();
    await expect(cache.cachedWithStale("s", 1, 100, async () => Promise.reject(new Error("db")))).rejects.toThrow("db");
    store.set("s", JSON.stringify("hit"));
    expect(await cache.cachedWithStale("s", 1, 100, async () => "unused")).toBe("hit");
  });
});

describe("cache without Redis", () => {
  it("is a no-op that still runs producers", async () => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    expect(cache.isCacheConfigured()).toBe(false);
    expect(await cache.cacheGet("k")).toBeNull();
    expect(await cache.cacheSet("k", 1, 1)).toBe(false);
    expect(await cache.cacheSetNx("k", 1, 1)).toBe(false);
    expect(await cache.cacheSetNxStatus("k", 1, 1)).toBe("unavailable");
    expect(await cache.cacheIncr("k", 1)).toBeNull();
    expect(await cache.cacheTake("k")).toBeNull();
    expect(await cache.cacheDeleteByPattern("k*")).toBe(0);
    await cache.cacheDelete("k");
    expect(await cache.cached("k", 1, async () => 5)).toBe(5);
    expect(commands).toHaveLength(0);
  });
});
