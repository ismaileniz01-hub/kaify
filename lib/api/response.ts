import { NextResponse } from "next/server";
import { ApiError, isProviderFault, type ApiErrorCode } from "@/lib/api/errors";
import { logger } from "@/lib/logger";
import { captureServerError } from "@/lib/observability/capture";
import { recordApiError } from "@/lib/resilience/error-monitor";
import { enterDegradedMode } from "@/lib/resilience/degraded-mode";

export type ApiWarningTrigger = "LIMIT_80" | "LIMIT_100";

export type ApiSuccess<T> = {
  success: true;
  data: T;
  warning_trigger?: ApiWarningTrigger;
};

export type ApiFailure = {
  success: false;
  error: {
    code: ApiErrorCode;
    message: string;
    details?: unknown;
  };
};

export type ApiResponseBody<T> = ApiSuccess<T> | ApiFailure;

type OkInit = {
  status?: number;
  warningTrigger?: ApiWarningTrigger;
};

/** Standardized success envelope. */
export function ok<T>(data: T, init: OkInit = {}): NextResponse<ApiSuccess<T>> {
  const body: ApiSuccess<T> = { success: true, data };
  if (init.warningTrigger) {
    body.warning_trigger = init.warningTrigger;
  }
  return NextResponse.json(body, { status: init.status ?? 200 });
}

/** Standardized failure envelope built from an ApiError. */
export function fail(error: ApiError): NextResponse<ApiFailure> {
  const includeDetails =
    error.details !== undefined &&
    !(
      process.env.NODE_ENV === "production" && error.code === "VALIDATION_ERROR"
    );

  const body: ApiFailure = {
    success: false,
    error: {
      code: error.code,
      message: error.message,
      ...(includeDetails ? { details: error.details } : {}),
    },
  };
  const response = NextResponse.json(body, { status: error.status });

  if (
    error.code === "RATE_LIMITED" ||
    error.code === "OTP_RESEND_COOLDOWN"
  ) {
    const details = error.details as
      | { retryAfterMs?: unknown; retryAfterSeconds?: unknown }
      | undefined;
    const retryAfterSeconds =
      typeof details?.retryAfterSeconds === "number" &&
      Number.isFinite(details.retryAfterSeconds)
        ? Math.max(1, Math.ceil(details.retryAfterSeconds))
        : typeof details?.retryAfterMs === "number" &&
            Number.isFinite(details.retryAfterMs)
          ? Math.max(1, Math.ceil(details.retryAfterMs / 1000))
          : null;
    if (retryAfterSeconds !== null) {
      response.headers.set("Retry-After", String(retryAfterSeconds));
    }
  }

  return response;
}

/**
 * Converts any thrown value into a standardized failure response.
 * Known ApiErrors are passed through; unknown errors are masked as 500
 * to avoid leaking internal details to the client.
 *
 * Server-side faults (5xx ApiErrors and unexpected throws) are reported to
 * Sentry; expected client errors (4xx: validation, auth, rate limit …) are
 * intentionally NOT captured to keep the error stream signal-rich.
 */
/**
 * Feeds a server fault into the resilience error monitor and trips degraded
 * mode when a 5xx spike is detected. No-op when the route is unknown.
 */
function monitorServerFault(
  route: string | undefined,
  status: number,
  code: ApiErrorCode,
  providerFault = false,
): void {
  if (!route) return;
  void recordApiError({ route, status, code, providerFault }).then((spike) => {
    if (spike.spikeDetected) {
      void enterDegradedMode(
        `5xx spike on ${route} (${spike.global5xxCount} in window)`,
      );
    }
  });
}

export function handleApiError(
  error: unknown,
  context?: { route?: string; requestId?: string | null },
): NextResponse<ApiFailure> {
  // K-114: the request id ties a 5xx response, its log line and its Sentry
  // event together; without it a user report could not be traced.
  const requestId = context?.requestId ?? undefined;
  if (error instanceof ApiError) {
    if (error.status >= 500) {
      logger.error("api server error", {
        code: error.code,
        error: error.message,
        route: context?.route,
        requestId,
      });
      captureServerError(error, { code: error.code, requestId, route: context?.route });
      monitorServerFault(context?.route, error.status, error.code, isProviderFault(error));
    }
    return fail(error);
  }

  logger.error("unhandled api error", {
    error: error instanceof Error ? error.message : "unknown error",
    stack: error instanceof Error ? error.stack : undefined,
    route: context?.route,
    requestId,
  });
  captureServerError(error, { code: "INTERNAL_ERROR", requestId, route: context?.route });
  monitorServerFault(context?.route, 500, "INTERNAL_ERROR");

  return fail(
    new ApiError("INTERNAL_ERROR", "Beklenmeyen bir sunucu hatası oluştu."),
  );
}
