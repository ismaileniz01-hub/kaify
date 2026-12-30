import type { LangCode } from "@/lib/lang-context-types";
import { isCompleteOtp, normalizeOtpInput } from "@/lib/auth/otp";
import { DEFAULT_RESEND_AFTER_SECONDS } from "./otp-resend-timer";
import { NATIVE_CLIENT_VERSION } from "./client-version";
import { supabase } from "./session";
import {
  deviceLoginCopy,
  nativeAuthErrorMessage,
  type NativeAuthPurpose,
} from "./login/native-login-copy";

export { NATIVE_CLIENT_VERSION };

type ApiSuccess<T> = { success: true; data: T };
type ApiFailure = {
  success: false;
  error?: { code?: string; message?: string; details?: unknown };
};

export type NativeOtpSendSuccess = {
  ok: true;
  resendAfterSeconds: number;
};

export type NativeOtpFailure = {
  ok: false;
  message: string;
  code?: string;
  retryAfterSeconds?: number;
};

async function parseApiJson<T>(
  response: Response,
): Promise<ApiSuccess<T> | ApiFailure> {
  try {
    return (await response.json()) as ApiSuccess<T> | ApiFailure;
  } catch {
    return {
      success: false,
      error: { code: "BAD_RESPONSE", message: "Unreadable server response." },
    };
  }
}

function readRetryAfterSeconds(response: Response, payload: ApiFailure): number | undefined {
  const header = response.headers.get("Retry-After");
  if (header) {
    const n = Number(header);
    if (Number.isFinite(n) && n > 0) return Math.ceil(n);
  }
  const details = payload.error?.details as
    | { retryAfterSeconds?: unknown; retryAfterMs?: unknown; resendAfterSeconds?: unknown }
    | undefined;
  if (typeof details?.retryAfterSeconds === "number" && details.retryAfterSeconds > 0) {
    return Math.ceil(details.retryAfterSeconds);
  }
  if (typeof details?.resendAfterSeconds === "number" && details.resendAfterSeconds > 0) {
    return Math.ceil(details.resendAfterSeconds);
  }
  if (typeof details?.retryAfterMs === "number" && details.retryAfterMs > 0) {
    return Math.max(1, Math.ceil(details.retryAfterMs / 1000));
  }
  return undefined;
}

function nativeSessionSuccess(
  accessToken: string,
  refreshToken: string,
  handoffTicket?: string,
) {
  return {
    ok: true as const,
    accessToken,
    refreshToken,
    ...(handoffTicket ? { handoffTicket } : {}),
  };
}

/**
 * Public Kaify OTP APIs (same server path as web). No Bearer — cookies unused;
 * verify returns access/refresh tokens for Capacitor origins.
 * No captcha token — backend skips captcha for native client versions/origins.
 */
async function publicAuthPost<T>(
  path: string,
  body: Record<string, unknown>,
  purpose: NativeAuthPurpose,
): Promise<
  | { ok: true; data: T }
  | { ok: false; message: string; code?: string; retryAfterSeconds?: number }
> {
  let response: Response;
  try {
    response = await fetch(`${__KAIFY_API_BASE__}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "X-Client-Version": NATIVE_CLIENT_VERSION,
      },
      body: JSON.stringify(body),
    });
  } catch {
    return {
      ok: false,
      message: nativeAuthErrorMessage("NETWORK_ERROR", purpose),
      code: "NETWORK_ERROR",
    };
  }

  const payload = await parseApiJson<T>(response);
  if (!response.ok || payload.success !== true) {
    const code = payload.success === false ? payload.error?.code : undefined;
    return {
      ok: false,
      message: nativeAuthErrorMessage(code, purpose),
      code,
      retryAfterSeconds:
        payload.success === false
          ? readRetryAfterSeconds(response, payload)
          : undefined,
    };
  }
  return { ok: true, data: payload.data };
}

export async function sendNativeEmailOtp(
  email: string,
  locale: LangCode = "en",
): Promise<NativeOtpSendSuccess | NativeOtpFailure> {
  // The store app only signs members in: an address without an account gets
  // ACCOUNT_NOT_FOUND instead of a code.
  const result = await publicAuthPost<{
    sent: true;
    resendAfterSeconds?: number;
  }>("/api/auth/otp/send", {
    email: email.trim().toLowerCase(),
    locale,
    intent: "login",
  }, "send");
  if (!result.ok) return result;
  const resendAfterSeconds =
    typeof result.data.resendAfterSeconds === "number" &&
    result.data.resendAfterSeconds > 0
      ? Math.ceil(result.data.resendAfterSeconds)
      : DEFAULT_RESEND_AFTER_SECONDS;
  return { ok: true, resendAfterSeconds };
}

export async function signInNativeWithPassword(
  email: string,
  password: string,
): Promise<
  | { ok: true; accessToken: string; refreshToken: string; handoffTicket?: string }
  | NativeOtpFailure
> {
  const trimmed = email.trim().toLowerCase();
  if (!trimmed.includes("@") || password.length < 8) {
    return { ok: false, message: deviceLoginCopy().enterEmailPassword };
  }

  const result = await publicAuthPost<{
    verified: true;
    session?: { accessToken: string; refreshToken: string };
    handoffTicket?: string;
  }>("/api/auth/password", {
    email: trimmed,
    password,
  }, "password");
  if (!result.ok) return result;

  const session = result.data.session;
  if (!session?.accessToken || !session.refreshToken) {
    return {
      ok: false,
      message: deviceLoginCopy().sessionNotReturned,
    };
  }

  // Best-effort local persist — handoff uses the API tokens + ticket, not getSession.
  try {
    await Promise.race([
      supabase.auth.setSession({
        access_token: session.accessToken,
        refresh_token: session.refreshToken,
      }),
      new Promise((resolve) => window.setTimeout(resolve, 2_000)),
    ]);
  } catch {
    // WKWebView may hang on locks; continue with bearer tokens.
  }
  return nativeSessionSuccess(
    session.accessToken,
    session.refreshToken,
    result.data.handoffTicket,
  );
}

export async function verifyNativeEmailOtp(
  email: string,
  token: string,
): Promise<
  | { ok: true; accessToken: string; refreshToken: string; handoffTicket?: string }
  | NativeOtpFailure
> {
  const normalized = normalizeOtpInput(token);
  if (!isCompleteOtp(normalized)) {
    return { ok: false, message: deviceLoginCopy().enterCodeLogin };
  }

  const result = await publicAuthPost<{
    verified: true;
    session?: { accessToken: string; refreshToken: string };
    handoffTicket?: string;
  }>("/api/auth/otp/verify", {
    email: email.trim().toLowerCase(),
    token: normalized,
  }, "verify");
  if (!result.ok) return result;

  const session = result.data.session;
  if (!session?.accessToken || !session.refreshToken) {
    return {
      ok: false,
      message: deviceLoginCopy().sessionNotReturned,
    };
  }

  // Best-effort local persist — handoff uses the API tokens + ticket, not getSession.
  try {
    await Promise.race([
      supabase.auth.setSession({
        access_token: session.accessToken,
        refresh_token: session.refreshToken,
      }),
      new Promise((resolve) => window.setTimeout(resolve, 2_000)),
    ]);
  } catch {
    // WKWebView may hang on locks; continue with bearer tokens.
  }
  return nativeSessionSuccess(
    session.accessToken,
    session.refreshToken,
    result.data.handoffTicket,
  );
}
