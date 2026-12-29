import { ApiError } from "@/lib/api/errors";
import { checkRateLimit } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";

/**
 * Per-user rate limiting for expensive endpoints (AI chat / photo analysis).
 *
 * The IP-based middleware limit protects the edge; this adds an account-scoped
 * ceiling so a single authenticated user cannot burst costly AI calls (cost +
 * abuse control) independent of the quota system. Backed by the same Upstash
 * store as the global limiter.
 */
export const AI_RATE_LIMITS = {
  chat: { requests: 20, windowMs: 60 * 1000 },
  analyze: { requests: 10, windowMs: 60 * 1000 },
  team_meeting: { requests: 8, windowMs: 60 * 1000 },
  avatar: { requests: 5, windowMs: 60 * 1000 },
  /** App bootstrap / bundle reads — must stay well above auth refresh storms. */
  session: { requests: 90, windowMs: 60 * 1000 },
  checkin: { requests: 20, windowMs: 60 * 1000 },
  steps: { requests: 30, windowMs: 60 * 1000 },
  film: { requests: 60, windowMs: 60 * 1000 },
  chest: { requests: 5, windowMs: 60 * 1000 },
  referral: { requests: 5, windowMs: 60 * 60 * 1000 },
  profile_export: { requests: 3, windowMs: 60 * 60 * 1000 },
  profile_delete: { requests: 2, windowMs: 24 * 60 * 60 * 1000 },
  /** Creem checkout session creation (each call creates a provider checkout). */
  billing_checkout: { requests: 10, windowMs: 10 * 60 * 1000 },
  waitlist: { requests: 5, windowMs: 60 * 60 * 1000 },
  subscribe: { requests: 5, windowMs: 60 * 60 * 1000 },
  /** Browser CSP reports — public, fail-open would invite log floods. */
  csp_report: { requests: 40, windowMs: 60 * 1000 },
  /** Same-origin avatar proxy: one leaderboard asks for dozens at once. */
  public_media: { requests: 600, windowMs: 60 * 1000 },
  /** Usage events and web-vitals beacons, sent in the background. */
  client_beacon: { requests: 240, windowMs: 60 * 1000 },
  /** Country leaderboard read. */
  public_leaderboard: { requests: 120, windowMs: 60 * 1000 },
  /**
   * Email OTP send, per address. Wide enough for a gym or carrier network
   * signing up together; one mailbox is held to OTP_TARGET_* below.
   */
  otp_send: { requests: 40, windowMs: 15 * 60 * 1000 },
  /** Email OTP verify, per address; guesses per mailbox: OTP_VERIFY_TARGET_RATE_LIMIT. */
  otp_verify: { requests: 80, windowMs: 15 * 60 * 1000 },
  /** Password sign-in, per address; guesses per account: PASSWORD_LOGIN_TARGET_RATE_LIMIT. */
  password_login: { requests: 40, windowMs: 15 * 60 * 1000 },
  /**
   * Token refresh / cookie establish / native handoff / logout. Needs a valid
   * token or one-time ticket, so it is not a brute-force surface; kept apart
   * from otp_verify so carrier-NAT users are not logged out by shared buckets.
   */
  auth_session: { requests: 120, windowMs: 15 * 60 * 1000 },
  health_probe: { requests: 30, windowMs: 60 * 1000 },
  /**
   * Background step upload (device sync token, no session), per IP. Phones on
   * carrier NAT share an IP, so the ceiling is wide; each token is also held
   * to the per-user `steps` limit.
   */
  health_sync: { requests: 600, windowMs: 60 * 1000 },
  /** Per-user write caps on cheap-to-call endpoints (K-090). */
  support_message: { requests: 10, windowMs: 60 * 60 * 1000 },
  push_subscribe: { requests: 10, windowMs: 60 * 60 * 1000 },
  consent_write: { requests: 30, windowMs: 60 * 60 * 1000 },
  /** Admin hub password unlock — brute-force guard. */
  admin_hub: { requests: 5, windowMs: 15 * 60 * 1000 },
} as const;

export type AiRateAction = keyof typeof AI_RATE_LIMITS;

/** Limits counted per address, for routes without a signed-in user. */
export type PublicRateAction = Extract<
  AiRateAction,
  | "waitlist"
  | "subscribe"
  | "otp_send"
  | "otp_verify"
  | "password_login"
  | "auth_session"
  | "health_probe"
  | "health_sync"
  | "csp_report"
  | "public_media"
  | "client_beacon"
  | "public_leaderboard"
>;

/** Soft reads / bootstrap: if Upstash is down, prefer memory fallback over blanking the app. */
const FAIL_OPEN_ACTIONS = new Set<AiRateAction>([
  "session",
  "checkin",
  "steps",
  "health_probe",
]);

export async function enforceUserRateLimit(
  userId: string,
  action: AiRateAction,
): Promise<void> {
  const config = AI_RATE_LIMITS[action];
  const result = await checkRateLimit(`ai:${action}:${userId}`, config, {
    failClosedInProduction: !FAIL_OPEN_ACTIONS.has(action),
  });

  if (!result.allowed) {
    logger.warn("user rate limit exceeded", { userId, action });
    throw new ApiError(
      "RATE_LIMITED",
      "You are sending requests too fast. Please wait a few seconds.",
      { retryAfterMs: result.resetMs },
    );
  }
}

/** IP-scoped limits for unauthenticated public endpoints. */
export async function enforcePublicRateLimit(
  ip: string,
  action: PublicRateAction,
): Promise<void> {
  const config = AI_RATE_LIMITS[action];
  // Health liveness must remain probeable without Upstash (CI + uptime monitors).
  // Background step uploads retry next hour anyway; a 256-bit token is no
  // guessing surface, so an Upstash outage must not drop them.
  const result = await checkRateLimit(`pub:${action}:${ip}`, config, {
    failClosedInProduction: action !== "health_probe" && action !== "health_sync",
  });

  if (!result.allowed) {
    logger.warn("public rate limit exceeded", { ip, action });
    throw new ApiError(
      "RATE_LIMITED",
      "You are sending requests too fast. Please wait a few seconds.",
      { retryAfterMs: result.resetMs },
    );
  }
}

/**
 * Per-target OTP send limit (email-hash bucket).
 * Complements IP limiting so rotating IPs cannot linearly bomb one address.
 * Never log or key on plaintext email — callers must pass a pre-hashed bucket.
 *
 * 5 / 15 min is stricter than a naive 5/hour short-window burst; kept as-is
 * (do not loosen). Hourly cap below additionally enforces ≤5 sends/hour.
 */
export const OTP_TARGET_RATE_LIMIT = {
  requests: 5,
  windowMs: 15 * 60 * 1000,
} as const;

/** Absolute hourly ceiling per hashed email (≤5 sends/hour). */
export const OTP_TARGET_HOURLY_RATE_LIMIT = {
  requests: 5,
  windowMs: 60 * 60 * 1000,
} as const;

/** Minimum gap between OTP sends for the same hashed email. */
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000;

export const OTP_RESEND_AFTER_SECONDS = 60;

/**
 * Wrong-code / verify attempts per hashed email FROM ONE CLIENT IP. Keyed on
 * email + IP so someone who knows an address cannot lock its owner out by
 * burning the bucket with wrong codes (K-017).
 */
export const OTP_VERIFY_TARGET_RATE_LIMIT = {
  requests: 5,
  windowMs: 15 * 60 * 1000,
} as const;

/**
 * Ceiling per hashed email across all IPs: stops distributed code guessing
 * (30 tries per 15 min over a 10^6 code space) while one attacker IP alone
 * can no longer reach it.
 */
export const OTP_VERIFY_EMAIL_CEILING = {
  requests: 30,
  windowMs: 15 * 60 * 1000,
} as const;

/**
 * Native (Capacitor) OTP sends skip reCAPTCHA, and an Origin header proves
 * nothing, so that path gets its own budget per IP and in total (K-014).
 */
export const OTP_NATIVE_SEND_IP_LIMIT = {
  // Phones on one carrier or gym network share an address.
  requests: 30,
  windowMs: 60 * 60 * 1000,
} as const;

export const OTP_NATIVE_SEND_GLOBAL_LIMIT = {
  requests: 300,
  windowMs: 60 * 60 * 1000,
} as const;

export async function enforceNativeOtpSendBudget(ip: string): Promise<void> {
  const perIp = await checkRateLimit(
    `pub:otp_send:native_ip:${ip}`,
    OTP_NATIVE_SEND_IP_LIMIT,
    { failClosedInProduction: true },
  );
  const global = perIp.allowed
    ? await checkRateLimit("pub:otp_send:native_global", OTP_NATIVE_SEND_GLOBAL_LIMIT, {
        failClosedInProduction: true,
      })
    : perIp;

  if (!perIp.allowed || !global.allowed) {
    logger.warn("native otp send budget exceeded", {
      scope: perIp.allowed ? "global" : "ip",
    });
    throw new ApiError(
      "RATE_LIMITED",
      "You are sending requests too fast. Please wait a few seconds.",
      { retryAfterMs: (perIp.allowed ? global : perIp).resetMs },
    );
  }
}

export async function enforceOtpTargetRateLimit(
  emailHash: string,
): Promise<void> {
  const result = await checkRateLimit(
    `pub:otp_send:target:${emailHash}`,
    OTP_TARGET_RATE_LIMIT,
    { failClosedInProduction: true },
  );

  if (!result.allowed) {
    logger.warn("otp target rate limit exceeded", {
      emailHashPrefix: emailHash.slice(0, 8),
    });
    throw new ApiError(
      "RATE_LIMITED",
      "You are sending requests too fast. Please wait a few seconds.",
      { retryAfterMs: result.resetMs },
    );
  }
}

export async function enforceOtpTargetHourlyRateLimit(
  emailHash: string,
): Promise<void> {
  const result = await checkRateLimit(
    `pub:otp_send:target_hour:${emailHash}`,
    OTP_TARGET_HOURLY_RATE_LIMIT,
    { failClosedInProduction: true },
  );

  if (!result.allowed) {
    logger.warn("otp target hourly rate limit exceeded", {
      emailHashPrefix: emailHash.slice(0, 8),
    });
    throw new ApiError(
      "RATE_LIMITED",
      "The hourly code limit for this email was reached. Please try again later.",
      { retryAfterMs: result.resetMs },
    );
  }
}

/**
 * Enforces the minimum 60s gap between OTP sends for one hashed email.
 * Distinct error code so native UI can drive the resend timer from Retry-After.
 */
export async function enforceOtpResendCooldown(
  emailHash: string,
): Promise<void> {
  const result = await checkRateLimit(
    `pub:otp_send:cooldown:${emailHash}`,
    { requests: 1, windowMs: OTP_RESEND_COOLDOWN_MS },
    { failClosedInProduction: true },
  );

  if (!result.allowed) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil(result.resetMs / 1000),
    );
    logger.warn("otp resend cooldown active", {
      emailHashPrefix: emailHash.slice(0, 8),
      retryAfterSeconds,
    });
    throw new ApiError(
      "OTP_RESEND_COOLDOWN",
      "Please wait a moment before requesting a new code.",
      {
        retryAfterMs: result.resetMs,
        retryAfterSeconds,
        resendAfterSeconds: retryAfterSeconds,
      },
    );
  }
}

/**
 * Password sign-in (store review account, /api/auth/password) per hashed email
 * from one client IP. The route already has an IP limit; without a per-email
 * ceiling, many IPs could keep guessing one known address (audit 2026-12-26).
 */
export const PASSWORD_LOGIN_TARGET_RATE_LIMIT = {
  requests: 5,
  windowMs: 15 * 60 * 1000,
} as const;

/** Ceiling per hashed email across all IPs for password sign-in. */
export const PASSWORD_LOGIN_EMAIL_CEILING = {
  requests: 20,
  windowMs: 60 * 60 * 1000,
} as const;

export async function enforcePasswordLoginRateLimit(
  emailHash: string,
  ip: string,
): Promise<void> {
  const perClient = await checkRateLimit(
    `pub:password_login:target:${emailHash}:${ip}`,
    PASSWORD_LOGIN_TARGET_RATE_LIMIT,
    { failClosedInProduction: true },
  );
  const result = perClient.allowed
    ? await checkRateLimit(`pub:password_login:email:${emailHash}`, PASSWORD_LOGIN_EMAIL_CEILING, {
        failClosedInProduction: true,
      })
    : perClient;

  if (!result.allowed) {
    logger.warn("password login target rate limit exceeded", {
      emailHashPrefix: emailHash.slice(0, 8),
    });
    throw new ApiError(
      "RATE_LIMITED",
      "Too many sign-in attempts. Please try again later.",
      { retryAfterMs: result.resetMs },
    );
  }
}

export async function enforceOtpVerifyTargetRateLimit(
  emailHash: string,
  ip: string,
): Promise<void> {
  const perClient = await checkRateLimit(
    `pub:otp_verify:target:${emailHash}:${ip}`,
    OTP_VERIFY_TARGET_RATE_LIMIT,
    { failClosedInProduction: true },
  );
  const result = perClient.allowed
    ? await checkRateLimit(`pub:otp_verify:email:${emailHash}`, OTP_VERIFY_EMAIL_CEILING, {
        failClosedInProduction: true,
      })
    : perClient;

  if (!result.allowed) {
    logger.warn("otp verify target rate limit exceeded", {
      emailHashPrefix: emailHash.slice(0, 8),
    });
    throw new ApiError(
      "RATE_LIMITED",
      "Too many wrong code attempts. Please try again later.",
      { retryAfterMs: result.resetMs },
    );
  }
}
