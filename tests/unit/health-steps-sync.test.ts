/**
 * Owner's picks (2026-12-22): the Health sheet opens only from Connect, once
 * granted the device stays connected, and the screen never says "synced"
 * when the save failed.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  platform: "ios" as "ios" | "android",
  requestAuthorization: vi.fn(),
  queryAggregated: vi.fn(),
  apiPost: vi.fn(),
  apiDelete: vi.fn(),
}));

vi.mock("@/lib/native/platform", () => ({
  isNativePlatform: async () => true,
  getNativePlatform: async () => h.platform,
}));
vi.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: () => true, isPluginAvailable: () => false },
  registerPlugin: () => ({}),
}));
vi.mock("@capgo/capacitor-health", () => ({
  Health: {
    isAvailable: async () => ({ available: true }),
    requestAuthorization: h.requestAuthorization,
    checkAuthorization: async () => ({ readAuthorized: ["steps"], readDenied: [] }),
    queryAggregated: h.queryAggregated,
    readSamples: async () => ({ samples: [] }),
    openHealthConnectSettings: async () => undefined,
  },
}));
vi.mock("@/lib/api/client", () => ({ apiPost: h.apiPost, apiDelete: h.apiDelete }));
vi.mock("@/lib/analytics-client-cache", () => ({ notifyAnalyticsUpdated: () => undefined }));

beforeEach(() => {
  localStorage.clear();
  h.platform = "ios";
  h.requestAuthorization.mockReset().mockResolvedValue({ readAuthorized: ["steps"], readDenied: [] });
  h.queryAggregated.mockReset().mockImplementation(async ({ startDate }: { startDate: string }) => ({
    samples: [{ startDate, value: 4321 }],
  }));
  h.apiPost.mockReset().mockResolvedValue({ synced: 7 });
  h.apiDelete.mockReset().mockResolvedValue({ revoked: true });
});

describe("step sync on launch", () => {
  it("never opens the Health sheet when the user has not tapped Connect", async () => {
    const mod = await import("@/lib/native/health-steps");
    const result = await mod.syncNativeHealthSteps({ force: true });
    expect(result).toEqual({ days: 0, todaySteps: 0 });
    expect(h.requestAuthorization).not.toHaveBeenCalled();
    expect(h.apiPost).not.toHaveBeenCalled();
  });
});

describe("connect", () => {
  it("stays connected after the sheet and syncs 7 days with the phone's time zone", async () => {
    const mod = await import("@/lib/native/health-steps");
    expect(await mod.connectHealthSteps()).toBe("connected");
    expect(mod.isHealthStepsConnected()).toBe(true);
    expect(h.requestAuthorization).toHaveBeenCalledTimes(1);

    const result = await mod.syncNativeHealthSteps({ force: true });
    expect(result.days).toBe(7);
    const [path, body] = h.apiPost.mock.calls.find(([p]) => p === "/api/health/steps")!;
    expect(path).toBe("/api/health/steps");
    const entries = (body as { entries: Array<{ source: string; timeZone: string; steps: number }> }).entries;
    expect(entries).toHaveLength(7);
    expect(entries.every((e) => e.source === "healthkit" && e.steps === 4321 && e.timeZone)).toBe(true);
    // A later sync does not ask again.
    await mod.syncNativeHealthSteps({ force: true });
    expect(h.requestAuthorization).toHaveBeenCalledTimes(1);
  });

  it("reports a failed save instead of claiming success", async () => {
    const mod = await import("@/lib/native/health-steps");
    await mod.connectHealthSteps();
    h.apiPost.mockRejectedValue(new Error("offline"));
    await expect(mod.syncNativeHealthSteps({ force: true })).rejects.toMatchObject({
      reason: "save_failed",
    });
    expect(mod.isHealthStepsConnected()).toBe(true);
  });

  it("labels Android rows as Health Connect", async () => {
    h.platform = "android";
    const mod = await import("@/lib/native/health-steps");
    expect(await mod.connectHealthSteps()).toBe("connected");
    await mod.syncNativeHealthSteps({ force: true });
    const [, body] = h.apiPost.mock.calls.find(([p]) => p === "/api/health/steps")!;
    const entries = (body as { entries: Array<{ source: string }> }).entries;
    expect(entries.every((e) => e.source === "health_connect")).toBe(true);
  });

  it("disconnect clears the flag and revokes background tokens", async () => {
    const mod = await import("@/lib/native/health-steps");
    await mod.connectHealthSteps();
    expect(await mod.disconnectHealthSteps()).toBe("disconnected");
    expect(mod.isHealthStepsConnected()).toBe(false);
    expect(h.apiDelete).toHaveBeenCalledWith("/api/health/sync-token");
  });
});
