/**
 * K-074: with three messages queued offline, only the first was sent when the
 * connection returned — the whole queue was dequeued up front and the later
 * sends hit the stale "sending" guard and were dropped.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

function stubSessionStorage() {
  const store = new Map<string, string>();
  vi.stubGlobal("sessionStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  });
}

beforeEach(() => {
  vi.resetModules();
  stubSessionStorage();
});
afterEach(() => vi.unstubAllGlobals());

describe("offline chat queue (K-074)", () => {
  it("sends every queued message in order", async () => {
    const q = await import("@/lib/chat/offline-queue");
    for (const text of ["one", "two", "three"]) q.enqueueOfflineChat("alex", text);
    const sent: string[] = [];
    await q.flushOfflineChats("alex", async (text) => {
      sent.push(text);
      return true;
    });
    expect(sent).toEqual(["one", "two", "three"]);
    expect(q.offlineQueueCount("alex")).toBe(0);
  });

  it("keeps the failed message and everything after it", async () => {
    const q = await import("@/lib/chat/offline-queue");
    for (const text of ["one", "two", "three"]) q.enqueueOfflineChat("alex", text);
    q.enqueueOfflineChat("maya", "other coach");
    await q.flushOfflineChats("alex", async (text) => text !== "two");
    expect(q.peekOfflineChats("alex").map((i) => i.text)).toEqual(["two", "three"]);
    expect(q.offlineQueueCount("maya")).toBe(1);
  });

  it("the chat panel flushes through the accept-then-remove helper", () => {
    const src = readFileSync(join(process.cwd(), "components/chat/LiveChatPanel.tsx"), "utf8");
    expect(src).not.toContain("dequeueOfflineChats");
    expect(src).toMatch(/await flushOfflineChats\(coachId,/);
    expect(src).toMatch(/if \(!text \|\| sendingRef\.current\) return false;/);
  });
});
