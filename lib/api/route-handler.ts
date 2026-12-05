import { type NextRequest } from "next/server";
import { assertAiAvailable } from "@/lib/api/ai-guard";
import { requireAdmin } from "@/lib/api/admin-guard";
import { requireUser, type AuthedUser } from "@/lib/api/auth-guard";
import { verifyCronSecret } from "@/lib/api/cron-auth";
import { handleApiError, ok } from "@/lib/api/response";
import {
  enforcePublicRateLimit,
  enforceUserRateLimit,
  type AiRateAction,
} from "@/lib/api/rate-guard";
import { requireSensitiveActionAuth } from "@/lib/auth/step-up";
import { assertUserDailyAiBudget, assertPlatformDailyAiBudget } from "@/lib/ai/daily-cost-cap";
import { assertCsrf } from "@/lib/security/csrf";
import { getClientIP } from "@/lib/api-security";
import { assertConsent } from "@/lib/services/consent.service";
import { CONSENT_TYPES } from "@/lib/legal/constants";
import { withSpan } from "@/lib/observability/tracing";
import { logger } from "@/lib/logger";
import { assertActiveEntitlement } from "@/lib/billing/entitlement";

export type RouteAuth = "user" | "admin" | "none";

export type RouteContext = {
  user: AuthedUser;
  request: NextRequest;
};

export type DefineRouteOptions = {
  route: string;
  auth?: RouteAuth;
  rateLimit?: AiRateAction;
  /** IP-scoped limit for auth:none routes (waitlist, subscribe, OTP, health). */
  publicRateLimit?: Extract<
    AiRateAction,
    | "waitlist"
    | "subscribe"
    | "otp_send"
    | "otp_verify"
    | "auth_session"
    | "health_probe"
    | "csp_report"
    | "public_media"
  >;
  requireAi?: boolean;
  dailyAiBudget?: boolean;
  /** MFA step-up for delete/export and similar destructive actions. */
  sensitiveAction?: boolean;
  /** Skip AAL2 for pre-MFA / step-up bootstrap routes. */
  skipMfa?: boolean;
  /**
   * Double-submit CSRF token. Defaults to required for authenticated
   * POST/PUT/PATCH/DELETE. Set `false` only for intentional exceptions;
   * set `true` to force CSRF on GET (e.g. export).
   */
  requireCsrf?: boolean;
  /** Terms + Privacy clickwrap recorded in consent_records. */
  requireTermsConsent?: boolean;
  /** GDPR Art. 9 AI / health processing consent. */
  requireAiConsent?: boolean;
  /** Explicit consent before body/food photo analysis. */
  requirePhotoConsent?: boolean;
  /** Server-authoritative paid entitlement; implied by requireAi. */
  requireSubscription?: boolean;
};

async function runRouteGuards(
  options: DefineRouteOptions,
  authMode: RouteAuth,
  user: AuthedUser,
  request: NextRequest,
): Promise<void> {
  if (authMode === "none" && options.publicRateLimit) {
    await enforcePublicRateLimit(getClientIP(request), options.publicRateLimit);
  }

  if (authMode !== "none" && options.rateLimit) {
    await enforceUserRateLimit(user.id, options.rateLimit);
  }

  if (authMode !== "none" && options.sensitiveAction) {
    await requireSensitiveActionAuth(user, request);
  }

  // Default CSRF on cookie-auth mutating requests; opt out with requireCsrf: false.
  const method = request.method.toUpperCase();
  const isMutating = ["POST", "PUT", "PATCH", "DELETE"].includes(method);
  const csrfRequired =
    (options.requireCsrf === true ||
      (options.requireCsrf !== false && authMode !== "none" && isMutating)) &&
    !request.headers.get("authorization")?.toLowerCase().startsWith("bearer ");
  if (csrfRequired) {
    await assertCsrf(request);
  }

  // K-047: these read-only lookups do not depend on each other, so they run
  // together (one wave instead of up to seven). Every check still has to
  // pass, and the error reported is the first failing one in this fixed
  // order, as before.
  const checks: Array<() => Promise<unknown>> = [];
  if (authMode !== "none" && options.requireTermsConsent) {
    checks.push(() => assertConsent(user.id, CONSENT_TYPES.TERMS_PRIVACY));
  }
  if (authMode !== "none" && options.requireAiConsent) {
    checks.push(() => assertConsent(user.id, CONSENT_TYPES.AI_HEALTH));
  }
  if (authMode !== "none" && options.requirePhotoConsent) {
    checks.push(() => assertConsent(user.id, CONSENT_TYPES.PHOTO_ANALYSIS));
  }
  if (
    authMode !== "none" &&
    (options.requireSubscription || options.requireAi)
  ) {
    checks.push(() => assertActiveEntitlement(user.id));
  }
  if (options.requireAi) {
    checks.push(() => assertAiAvailable());
    checks.push(() => assertPlatformDailyAiBudget());
  }
  if (authMode !== "none" && options.dailyAiBudget) {
    checks.push(() => assertUserDailyAiBudget(user.id));
  }
  await assertAllInOrder(checks);
}

/** Runs every check concurrently; rethrows the first failure in list order. */
export async function assertAllInOrder(
  checks: Array<() => Promise<unknown>>,
): Promise<void> {
  const results = await Promise.allSettled(checks.map((check) => check()));
  for (const result of results) {
    if (result.status === "rejected") throw result.reason;
  }
}

async function resolveRouteUser(
  authMode: RouteAuth,
  options: DefineRouteOptions,
  request: NextRequest,
): Promise<AuthedUser> {
  if (authMode === "admin") {
    return requireAdmin();
  }
  if (authMode === "none") {
    return { id: "", email: undefined };
  }
  return requireUser({ skipMfa: options.skipMfa, request });
}

/**
 * Standard API route wrapper: auth → rate limit → AI guards → handler → envelope.
 */
export function defineRoute<T>(
  options: DefineRouteOptions,
  handler: (ctx: RouteContext) => Promise<T>,
) {
  const authMode = options.auth ?? "user";

  return async (request: NextRequest) => {
    return withSpan(
      options.route,
      async () => {
        try {
          const user = await resolveRouteUser(authMode, options, request);
          await runRouteGuards(options, authMode, user, request);
          const result = await handler({ user, request });
          return ok(result);
        } catch (error) {
          return handleApiError(error, { route: options.route, requestId: request.headers.get("x-request-id") });
        }
      },
      { auth: authMode, method: request.method },
    );
  };
}

/**
 * Like defineRoute but the handler returns a raw Response (SSE, file download, redirect).
 */
export function defineRouteRaw(
  options: DefineRouteOptions,
  handler: (ctx: RouteContext) => Promise<Response>,
) {
  const authMode = options.auth ?? "user";

  return async (request: NextRequest) => {
    return withSpan(
      options.route,
      async () => {
        try {
          const user = await resolveRouteUser(authMode, options, request);
          await runRouteGuards(options, authMode, user, request);
          return await handler({ user, request });
        } catch (error) {
          return handleApiError(error, { route: options.route, requestId: request.headers.get("x-request-id") });
        }
      },
      { auth: authMode, method: request.method },
    );
  };
}

export type DynamicRouteContext<TParams> = RouteContext & {
  params: TParams;
};

/**
 * Route wrapper for dynamic segments (`[coachId]`, etc.).
 */
export function defineDynamicRoute<TParams>(
  options: DefineRouteOptions,
  handler: (ctx: DynamicRouteContext<TParams>) => Promise<unknown>,
) {
  const authMode = options.auth ?? "user";

  return async (
    request: NextRequest,
    routeCtx: { params: Promise<TParams> },
  ) => {
    return withSpan(
      options.route,
      async () => {
        try {
          const user = await resolveRouteUser(authMode, options, request);
          await runRouteGuards(options, authMode, user, request);
          const params = await routeCtx.params;
          const result = await handler({ user, request, params });
          return ok(result);
        } catch (error) {
          return handleApiError(error, { route: options.route, requestId: request.headers.get("x-request-id") });
        }
      },
      { auth: authMode, method: request.method },
    );
  };
}

export function defineDynamicRouteRaw<TParams>(
  options: DefineRouteOptions,
  handler: (ctx: DynamicRouteContext<TParams>) => Promise<Response>,
) {
  const authMode = options.auth ?? "user";

  return async (
    request: NextRequest,
    routeCtx: { params: Promise<TParams> },
  ) => {
    return withSpan(
      options.route,
      async () => {
        try {
          const user = await resolveRouteUser(authMode, options, request);
          await runRouteGuards(options, authMode, user, request);
          const params = await routeCtx.params;
          return await handler({ user, request, params });
        } catch (error) {
          return handleApiError(error, { route: options.route, requestId: request.headers.get("x-request-id") });
        }
      },
      { auth: authMode, method: request.method },
    );
  };
}

export type CronRouteContext = {
  request: NextRequest;
};

/**
 * Cron route wrapper — verifies CRON_SECRET before running the handler.
 */
export function defineCronRoute<T>(
  route: string,
  handler: (ctx: CronRouteContext) => Promise<T>,
) {
  return async (request: NextRequest) => {
    return withSpan(
      route,
      async () => {
        if (!verifyCronSecret(request)) {
          // K-059: a rotated or missing secret used to fail silently.
          logger.warn("cron unauthorized", {
            route,
            hasAuthorization: request.headers.has("authorization"),
            requestId: request.headers.get("x-request-id"),
          });
          return new Response("Unauthorized", { status: 401 });
        }
        try {
          const result = await handler({ request });
          return ok(result);
        } catch (error) {
          return handleApiError(error, { route, requestId: request.headers.get("x-request-id") });
        }
      },
      { auth: "cron", method: request.method },
    );
  };
}

export function defineCronRouteRaw(
  route: string,
  handler: (ctx: CronRouteContext) => Promise<Response>,
) {
  return async (request: NextRequest) => {
    return withSpan(
      route,
      async () => {
        if (!verifyCronSecret(request)) {
          // K-059: a rotated or missing secret used to fail silently.
          logger.warn("cron unauthorized", {
            route,
            hasAuthorization: request.headers.has("authorization"),
            requestId: request.headers.get("x-request-id"),
          });
          return new Response("Unauthorized", { status: 401 });
        }
        try {
          return await handler({ request });
        } catch (error) {
          return handleApiError(error, { route, requestId: request.headers.get("x-request-id") });
        }
      },
      { auth: "cron", method: request.method },
    );
  };
}
