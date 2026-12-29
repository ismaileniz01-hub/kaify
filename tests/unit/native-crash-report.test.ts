import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const sentry = vi.hoisted(() => ({ captureMessage: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@sentry/nextjs", async (original) => ({ ...(await original<object>()), ...sentry }));
vi.mock("@/lib/api/rate-guard", async (original) => ({
  ...(await original<object>()),
  enforcePublicRateLimit: async () => undefined,
}));

const report = {
  platform: "ios",
  kind: "crash",
  appVersion: "1.0.5",
  buildVersion: "30",
  osVersion: "iPhone OS 18.2",
  deviceType: "iPhone16,1",
  signal: 11,
  terminationReason: "Namespace SIGNAL, Code 11",
  frames: ["App+1234", "WebKit+99"],
};
const send = async (body: unknown) => {
  const { POST } = await import("@/app/api/rum/native-crash/route");
  return POST(
    new NextRequest("https://kaifyai.org/api/rum/native-crash", {
      method: "POST",
      body: JSON.stringify(body),
      headers: { "content-type": "application/json", "user-agent": "KaifyNative CrashReporter/1 (iOS)" },
    }),
  );
};

describe("iPhone crash reports", () => {
  it("become one Sentry issue per place in the code", async () => {
    expect((await send(report)).status).toBe(200);
    const [title, options] = sentry.captureMessage.mock.calls[0];
    expect(title).toContain("Code 11");
    expect(options).toMatchObject({ level: "fatal", fingerprint: ["ios-native", "crash", "11", "App+1234", "WebKit+99"] });
  });

  it("refuses anything else", async () => {
    sentry.captureMessage.mockClear();
    expect((await send({ ...report, frames: Array(500).fill("x") })).status).toBe(400);
    expect((await send("hello")).status).toBe(400);
    expect(sentry.captureMessage).not.toHaveBeenCalled();
  });

  it("passes the origin check only as the app itself", async () => {
    const { isAllowedOrigin, isLikelyBot } = await import("@/lib/api-security");
    const from = (headers: Record<string, string>) =>
      new NextRequest("https://kaifyai.org/api/rum/native-crash", { method: "POST", headers });
    const app = { "user-agent": "KaifyNative CrashReporter/1 (iOS)" };
    expect(isAllowedOrigin(from(app))).toBe(true);
    expect(isLikelyBot(from(app))).toBe(false);
    expect(isAllowedOrigin(from({ ...app, origin: "https://evil.example" }))).toBe(false);
  });
});
