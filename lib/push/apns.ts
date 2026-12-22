import "server-only";
import { createPrivateKey, sign, type KeyObject } from "node:crypto";
import { connect, constants, type ClientHttp2Session } from "node:http2";
import { logger } from "@/lib/logger";
import type { NativePushPayload } from "@/lib/push/fcm";

/**
 * Apple Push Notification service, spoken directly.
 *
 * The iPhone app registers with Apple and sends us Apple's device token (hex).
 * Firebase cannot deliver to that token unless the app also ships the Firebase
 * SDK, so iOS pushes never arrived. Needs an APNs key (.p8) from the Apple
 * Developer account: APNS_KEY_ID, APNS_TEAM_ID, APNS_PRIVATE_KEY.
 */
const BUNDLE_ID = "org.kaifyai.app";
/** Apple accepts a provider token for 20-60 minutes. */
const JWT_TTL_MS = 50 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 10_000;

type ApnsConfig = { keyId: string; teamId: string; key: KeyObject; origin: string };

let config: ApnsConfig | null | undefined;
let jwt: { value: string; issuedAt: number } | null = null;
let session: ClientHttp2Session | null = null;

/** Apple device tokens are plain hex; Firebase tokens contain ":" and "-". */
export function isApnsDeviceToken(token: string): boolean {
  return /^[0-9a-fA-F]{64,200}$/.test(token);
}

function loadConfig(): ApnsConfig | null {
  if (config !== undefined) return config;
  const keyId = process.env.APNS_KEY_ID?.trim();
  const teamId = process.env.APNS_TEAM_ID?.trim();
  const pem = process.env.APNS_PRIVATE_KEY?.replace(/\\n/g, "\n").trim();
  if (!keyId || !teamId || !pem) return (config = null);
  try {
    const sandbox = process.env.APNS_SANDBOX === "1";
    config = {
      keyId,
      teamId,
      key: createPrivateKey(pem),
      origin: sandbox ? "https://api.sandbox.push.apple.com" : "https://api.push.apple.com",
    };
  } catch (error) {
    logger.error("apns invalid APNS_PRIVATE_KEY", {
      error: error instanceof Error ? error.message : "unknown",
    });
    config = null;
  }
  return config;
}

export function isApnsConfigured(): boolean {
  return loadConfig() !== null;
}

function providerToken({ keyId, teamId, key }: ApnsConfig): string {
  const now = Date.now();
  if (jwt && now - jwt.issuedAt < JWT_TTL_MS) return jwt.value;
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const body = `${part({ alg: "ES256", kid: keyId })}.${part({ iss: teamId, iat: Math.floor(now / 1000) })}`;
  const signature = sign("sha256", Buffer.from(body), { key, dsaEncoding: "ieee-p1363" });
  jwt = { value: `${body}.${signature.toString("base64url")}`, issuedAt: now };
  return jwt.value;
}

/** One connection is shared: Apple treats many short ones as abuse. */
function openSession(origin: string): ClientHttp2Session {
  if (session && !session.closed && !session.destroyed) return session;
  const next = connect(origin);
  const drop = () => {
    if (session === next) session = null;
  };
  next.on("error", (error) => {
    logger.warn("apns connection error", { error: error.message });
    drop();
  });
  next.on("goaway", drop);
  next.on("close", drop);
  // A waiting notification keeps the process alive, an idle connection must not.
  next.unref();
  session = next;
  return next;
}

/** Closes the connection and forgets cached settings (tests, key rotation). */
export function resetApns(): void {
  session?.close();
  session = null;
  config = undefined;
  jwt = null;
}

function post(cfg: ApnsConfig, token: string, body: string, collapseId?: string) {
  return new Promise<{ status: number; reason: string }>((resolve, reject) => {
    const request = openSession(cfg.origin).request({
      [constants.HTTP2_HEADER_METHOD]: "POST",
      [constants.HTTP2_HEADER_PATH]: `/3/device/${token}`,
      authorization: `bearer ${providerToken(cfg)}`,
      "apns-topic": BUNDLE_ID,
      "apns-push-type": "alert",
      "apns-priority": "10",
      ...(collapseId ? { "apns-collapse-id": collapseId } : {}),
    });
    let status = 0;
    let text = "";
    request.setEncoding("utf8");
    request.setTimeout(REQUEST_TIMEOUT_MS, () => {
      request.close(constants.NGHTTP2_CANCEL);
      reject(new Error("apns timeout"));
    });
    request.on("response", (headers) => {
      status = Number(headers[constants.HTTP2_HEADER_STATUS]);
    });
    request.on("data", (chunk: string) => {
      text += chunk;
    });
    request.on("error", reject);
    request.on("end", () => {
      let reason = "";
      try {
        reason = text ? String((JSON.parse(text) as { reason?: string }).reason ?? "") : "";
      } catch {
        reason = "unreadable";
      }
      if (status) resolve({ status, reason });
      else reject(new Error("apns closed without an answer"));
    });
    request.end(body);
  });
}

/** Sends one notification. `invalidToken` means the device is gone (caller may prune). */
export async function sendApnsMessage(
  token: string,
  payload: NativePushPayload,
): Promise<{ ok: boolean; invalidToken: boolean }> {
  const cfg = loadConfig();
  if (!cfg) return { ok: false, invalidToken: false };

  const body = JSON.stringify({
    aps: { alert: { title: payload.title, body: payload.body }, sound: "default", badge: 1 },
    url: payload.url ?? "/welcome",
    tag: payload.tag ?? "",
  });
  // Apple allows 64 bytes; the same tag replaces the older notification.
  const collapseId =
    payload.tag && Buffer.byteLength(payload.tag) <= 64 && /^[\x21-\x7e]+$/.test(payload.tag)
      ? payload.tag
      : undefined;

  try {
    const { status, reason } = await post(cfg, token, body, collapseId);
    if (status === 200) return { ok: true, invalidToken: false };
    const invalidToken =
      status === 410 || reason === "BadDeviceToken" || reason === "DeviceTokenNotForTopic";
    if (reason === "ExpiredProviderToken") jwt = null;
    if (!invalidToken) logger.warn("apns send failed", { status, reason });
    return { ok: false, invalidToken };
  } catch (error) {
    logger.warn("apns send failed", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false, invalidToken: false };
  }
}
