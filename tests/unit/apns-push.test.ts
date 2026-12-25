/** Apple push, end to end against a local HTTP/2 server that plays Apple. */
import { createPublicKey, generateKeyPairSync, verify } from "node:crypto";
import { createServer, type Http2Server } from "node:http2";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

type Seen = { path: string; headers: Record<string, unknown>; body: Record<string, unknown> };
const apple = vi.hoisted(() => ({ port: 0, connections: 0, origins: [] as string[] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("node:http2", async (original) => {
  const real = await original<typeof import("node:http2")>();
  const connect = (origin: string) => {
    apple.connections += 1;
    apple.origins.push(origin);
    return real.connect(`http://127.0.0.1:${apple.port}`);
  };
  return { ...real, connect, default: { ...real, connect } };
});

import { isApnsConfigured, isApnsDeviceToken, resetApns, sendApnsMessage } from "@/lib/push/apns";

const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const PEM = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
const DEVICE = "a1".repeat(32);
const answers = new Map<string, { status: number; reason?: string }>();
const seen: Seen[] = [];
let server: Http2Server;

beforeAll(async () => {
  server = createServer();
  server.on("stream", (stream, headers) => {
    let text = "";
    stream.on("data", (chunk) => (text += chunk));
    stream.on("end", () => {
      const path = String(headers[":path"]);
      seen.push({ path, headers, body: JSON.parse(text) as Record<string, unknown> });
      const answer = answers.get(path.split("/").pop() ?? "") ?? { status: 200 };
      stream.respond({ ":status": answer.status });
      stream.end(answer.reason ? JSON.stringify({ reason: answer.reason }) : "");
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  apple.port = (server.address() as AddressInfo).port;
});
afterAll(() => {
  resetApns();
  server.close();
});
beforeEach(() => {
  resetApns();
  seen.length = 0;
  answers.clear();
  apple.connections = 0;
  apple.origins = [];
  vi.stubEnv("APNS_KEY_ID", "KEY1234567");
  vi.stubEnv("APNS_TEAM_ID", "TEAM123456");
  vi.stubEnv("APNS_PRIVATE_KEY", PEM.replace(/\n/g, "\\n"));
  vi.stubEnv("APNS_SANDBOX", "");
});

describe("Apple push notifications", () => {
  it("delivers a signed alert to the device", async () => {
    const result = await sendApnsMessage(DEVICE, { title: "Serin tehlikede!", body: "Aç", url: "/streak", tag: "streak" });
    expect(result).toEqual({ ok: true, invalidToken: false });
    expect(apple.origins).toEqual(["https://api.push.apple.com"]);
    const [{ path, headers, body }] = seen;
    expect(path).toBe(`/3/device/${DEVICE}`);
    expect(headers).toMatchObject({
      "apns-topic": "org.kaifyai.app",
      "apns-push-type": "alert",
      "apns-collapse-id": "streak",
    });
    expect(body).toMatchObject({
      aps: { alert: { title: "Serin tehlikede!", body: "Aç" }, sound: "default" },
      url: "/streak",
    });

    const [head, claims, signature] = String(headers.authorization).replace("bearer ", "").split(".");
    const read = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString()) as Record<string, unknown>;
    expect(read(head)).toEqual({ alg: "ES256", kid: "KEY1234567" });
    expect(read(claims).iss).toBe("TEAM123456");
    const key = createPublicKey(publicKey.export({ type: "spki", format: "pem" }));
    expect(
      verify("sha256", Buffer.from(`${head}.${claims}`), { key, dsaEncoding: "ieee-p1363" }, Buffer.from(signature, "base64url")),
    ).toBe(true);
  });

  it("shares one connection and one provider token", async () => {
    await Promise.all(Array.from({ length: 20 }, () => sendApnsMessage(DEVICE, { title: "t", body: "b" })));
    expect(seen).toHaveLength(20);
    expect(apple.connections).toBe(1);
    expect(new Set(seen.map((s) => s.headers.authorization)).size).toBe(1);
  });

  it("only reports the device gone when Apple says so", async () => {
    const gone = "b2".repeat(32);
    const wrong = "c3".repeat(32);
    const busy = "d4".repeat(32);
    answers.set(gone, { status: 410, reason: "Unregistered" });
    answers.set(wrong, { status: 400, reason: "BadDeviceToken" });
    answers.set(busy, { status: 429, reason: "TooManyRequests" });
    const send = (token: string) => sendApnsMessage(token, { title: "t", body: "b" });
    expect(await send(gone)).toEqual({ ok: false, invalidToken: true });
    expect(await send(wrong)).toEqual({ ok: false, invalidToken: true });
    expect(await send(busy)).toEqual({ ok: false, invalidToken: false });
  });

  it("stays off without a key or with a broken one", async () => {
    vi.stubEnv("APNS_PRIVATE_KEY", "");
    expect(isApnsConfigured()).toBe(false);
    resetApns();
    vi.stubEnv("APNS_PRIVATE_KEY", "not a key");
    expect(isApnsConfigured()).toBe(false);
    expect(await sendApnsMessage(DEVICE, { title: "t", body: "b" })).toEqual({ ok: false, invalidToken: false });
  });

  it("tells Apple tokens from Firebase tokens", () => {
    expect(isApnsDeviceToken(DEVICE)).toBe(true);
    expect(isApnsDeviceToken("fMEQ:APA91bH-xyz_0123456789abcdef0123456789abcdef0123456789abcdef0123")).toBe(false);
  });
});
