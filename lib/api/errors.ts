/**
 * Standardized API error model.
 * Every route converts failures into an ApiError, which maps to a stable
 * HTTP status code and a machine-readable error code for the frontend.
 */

export const API_ERROR_STATUS = {
  VALIDATION_ERROR: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  /** Plan/daily limit hit. Chat streams still use 403 so SSE clients see !ok. */
  QUOTA_EXCEEDED: 403,
  STEP_UP_REQUIRED: 403,
  NOT_FOUND: 404,
  /** Sign-in code asked for an address with no confirmed account. */
  ACCOUNT_NOT_FOUND: 404,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  /** OTP resend before the per-email cooldown elapsed. */
  OTP_RESEND_COOLDOWN: 429,
  INTERNAL_ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
} as const;

export type ApiErrorCode = keyof typeof API_ERROR_STATUS;

const providerFaults = new WeakSet<object>();

/**
 * K-004: marks a 5xx that came from an AI provider (timeout, upstream error).
 * Only these feed the spike detector that turns on degraded mode; a user's
 * own bad requests, our own 503s and unrelated bugs do not.
 */
export function markProviderFault<E extends object>(error: E): E {
  providerFaults.add(error);
  return error;
}

export function isProviderFault(error: unknown): boolean {
  return typeof error === "object" && error !== null && providerFaults.has(error);
}

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;
  readonly details?: unknown;

  constructor(code: ApiErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = API_ERROR_STATUS[code];
    this.details = details;
  }
}
