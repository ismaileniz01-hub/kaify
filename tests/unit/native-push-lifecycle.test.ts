/** A phone keeps its push registration over restarts and loses it at sign-out. */
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({ api: [] as string[], registered: 0, permission: "granted", failPost: false }));
vi.mock("@/lib/api/client", () => ({
  apiPost: async (path: string, body: { token: string }) => {
    if (calls.failPost) throw new Error("offline");
    calls.api.push(`POST ${path} ${body.token}`);
  },
  apiDelete: async (path: string, body: { token: string }) => void calls.api.push(`DELETE ${path} ${body.token}`),
}));
vi.mock("@/lib/native/platform", () => ({ isNativePlatform: async () => true }));
vi.mock("@capacitor/core", () => ({ Capacitor: { getPlatform: () => "ios" } }));
vi.mock("@capacitor/push-notifications", () => ({
  PushNotifications: {
    checkPermissions: async () => ({ receive: calls.permission }),
    requestPermissions: async () => ({ receive: calls.permission }),
    register: async () => void (calls.registered += 1),
  },
}));

import {
  hasActiveNativeSubscription,
  onNativeToken,
  refreshNativePush,
  releaseNativePush,
  subscribeToNativePush,
} from "@/lib/push/native-client";
import { clearStoredNativeToken, setStoredNativeToken } from "@/lib/push/native-token-store";

function storage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

describe("native push lifecycle", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", storage());
    vi.stubGlobal("sessionStorage", storage());
    Object.assign(calls, { api: [], registered: 0, permission: "granted", failPost: false });
    clearStoredNativeToken();
  });

  it("is still on after the app was closed", async () => {
    setStoredNativeToken("t1");
    vi.stubGlobal("sessionStorage", storage()); // what an app restart does
    expect(await hasActiveNativeSubscription()).toBe(true);
    await refreshNativePush();
    expect(calls.registered).toBe(1);
  });

  it("does not register a phone whose owner never switched it on", async () => {
    await refreshNativePush();
    expect(calls.registered).toBe(0);
  });

  it("moves the registration when the phone gets a new token", async () => {
    setStoredNativeToken("old");
    await onNativeToken("old", "ios");
    expect(calls.api).toEqual([]);
    await onNativeToken("new", "ios");
    expect(calls.api).toEqual(["POST /api/push/native new", "DELETE /api/push/native old"]);
  });

  it("does not claim to be on when the server never got the token", async () => {
    setStoredNativeToken("t1");
    calls.failPost = true;
    expect(await subscribeToNativePush()).toEqual({ ok: false, reason: "error" });
    expect(await hasActiveNativeSubscription()).toBe(false);
  });

  it("sign-out tells the server to forget this phone while signed in", async () => {
    setStoredNativeToken("t1");
    await releaseNativePush();
    expect(calls.api).toEqual(["DELETE /api/push/native t1"]);
    const logout = readFileSync("lib/auth/logout.ts", "utf8");
    const body = logout.slice(logout.indexOf("export async function signOutUser"));
    expect(body.indexOf("releaseNativePush")).toBeGreaterThan(0);
    expect(body.indexOf("releaseNativePush")).toBeLessThan(body.indexOf("clearAuthLocalState()"));
    expect(body.indexOf("releaseNativePush")).toBeLessThan(body.indexOf("/api/auth/session/logout"));
  });
});
