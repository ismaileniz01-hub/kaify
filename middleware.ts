import { NextResponse, NextRequest } from "next/server";
import { getClientIP, isLikelyBot, isAllowedOrigin } from "@/lib/api-security";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  buildContentSecurityPolicy,
  buildCspReportingEndpoints,
  generateCspNonce,
  isLegalContentPath,
} from "@/lib/security/csp";
import { CSP_REPORT_PATH } from "@/lib/security/csp-report";
import { attachCsrfCookie } from "@/lib/security/csrf-crypto";
import { logger } from "@/lib/logger";
import { updateSupabaseSession } from "@/lib/supabase/middleware";
import { isMarketingPath, isProtectedProductPath } from "@/lib/seo/policy";
import {
  isLegacyPublicApi,
  legacyApiDeprecationHeaders,
} from "@/lib/api/v1-manifest";
import {
  applyNativeOtpCorsHeaders,
  isNativeOtpPath,
  isNativeOtpRequest,
} from "@/lib/native/otp-cors";
import {
  isKaifyAppUserAgent,
  isNativeShellOrigin,
  NATIVE_CORS_ALLOW_HEADERS,
} from "@/lib/native/webview-request";
import { NATIVE_ENTRY_PATH } from "@/lib/native/app-entry";
import {
  NATIVE_HANDOFF_QUERY,
  NATIVE_SESSION_HINT_COOKIE,
} from "@/lib/native/native-entry-boot";
import { LANG_COOKIE, langFromRequest } from "@/lib/i18n/request-lang";
import { WRITTEN_HEADER, publicPath, writtenPath } from "@/lib/i18n/written-pages";
import { isSuspiciousPath } from "@/lib/security/suspicious-paths";

const RATE_LIMIT_CONFIG = {
  api: { requests: 400, windowMs: 60 * 1000 },
  page: { requests: 300, windowMs: 60 * 1000 },
  health: { requests: 10, windowMs: 60 * 1000 },
  /** Anonymous marketing/legal — higher ceiling when rate limit still applied. */
  marketing: { requests: 600, windowMs: 60 * 1000 },
};

/** Headers native + web clients may send on credentialed API calls. */
const CORS_ALLOW_HEADERS =
  "Authorization, Content-Type, Accept, Idempotency-Key, X-Client-Version, X-CSRF-Token, x-csrf-token";

function attachCorsHeaders(request: NextRequest, response: NextResponse) {
  const origin = request.headers.get("origin");
  if (origin && isAllowedOrigin(request)) {
    response.headers.set("Access-Control-Allow-Origin", origin);
    response.headers.set("Access-Control-Allow-Credentials", "true");
    response.headers.set("Access-Control-Allow-Headers", CORS_ALLOW_HEADERS);
    response.headers.set(
      "Access-Control-Allow-Methods",
      "GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS",
    );
    response.headers.append("Vary", "Origin");
  }
  return response;
}

function hasSupabaseAuthCookie(request: NextRequest): boolean {
  return request.cookies
    .getAll()
    .some(
      (c) =>
        c.name.includes("auth-token") ||
        (c.name.startsWith("sb-") && c.name.includes("auth")),
    );
}

function hasNativeSessionHint(request: NextRequest): boolean {
  return request.cookies.get(NATIVE_SESSION_HINT_COOKIE)?.value === "1";
}

function hasNativeHandoffQuery(request: NextRequest): boolean {
  return request.nextUrl.searchParams.get(NATIVE_HANDOFF_QUERY) === "1";
}

function attachNativeSessionHint(response: NextResponse): void {
  response.cookies.set(NATIVE_SESSION_HINT_COOKIE, "1", {
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
    sameSite: "lax",
    secure: true,
    httpOnly: false,
  });
  response.headers.set("Cache-Control", "private, no-store");
}

function getRateLimitBucket(pathname: string): keyof typeof RATE_LIMIT_CONFIG {
  if (pathname === "/api/health") return "health";
  if (pathname.startsWith("/api/")) return "api";
  if (isMarketingPath(pathname)) return "marketing";
  return "page";
}

/**
 * Edge middleware covers every navigation + API call.
 * API + page traffic soft-open in production when Upstash flaps (memory fallback)
 * so a Redis outage does not 429 the whole product. Expensive AI handlers still
 * fail-closed via enforceUserRateLimit. Health probes skip rate limiting above.
 */
const RATE_LIMIT_SOFT =
  process.env.NODE_ENV === "production"
    ? ({ failClosedInProduction: false } as const)
    : undefined;

async function finalizeResponse(
  forwardedRequest: NextRequest,
  _nonce: string,
  requestId: string,
  pathname: string,
  contentSecurityPolicy: string,
  rateLimit?: { limit: number; remaining: number },
  options?: {
    skipSessionRefresh?: boolean;
    response?: NextResponse;
    /** K-119: no Set-Cookie on cacheable anonymous marketing HTML. */
    skipCsrfCookie?: boolean;
  },
) {
  const response =
    options?.response ??
    (options?.skipSessionRefresh
      ? NextResponse.next({
          request: { headers: forwardedRequest.headers },
        })
      : (await updateSupabaseSession(forwardedRequest)).response);

  response.headers.set("Content-Security-Policy", contentSecurityPolicy);
  response.headers.set("Reporting-Endpoints", buildCspReportingEndpoints());
  response.headers.set("X-Request-ID", requestId);
  const origin = forwardedRequest.headers.get("origin");
  if (pathname.startsWith("/api/") && isNativeShellOrigin(origin)) {
    response.headers.set("Access-Control-Allow-Origin", origin!);
    response.headers.set(
      "Access-Control-Allow-Methods",
      "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    );
    response.headers.set(
      "Access-Control-Allow-Headers",
      NATIVE_CORS_ALLOW_HEADERS,
    );
    response.headers.set("Access-Control-Max-Age", "600");
    response.headers.append("Vary", "Origin");
  }
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-XSS-Protection", "1; mode=block");
  response.headers.set(
    "Permissions-Policy",
    "camera=(self), microphone=(self), geolocation=(), browsing-topics=(), interest-cohort=()",
  );
  if (rateLimit) {
    response.headers.set("X-RateLimit-Limit", String(rateLimit.limit));
    response.headers.set("X-RateLimit-Remaining", String(rateLimit.remaining));
  }

  if (pathname.startsWith("/api/v1/")) {
    response.headers.set("X-API-Version", "v1");
  } else if (isLegacyPublicApi(pathname)) {
    for (const [key, value] of Object.entries(legacyApiDeprecationHeaders(pathname) ?? {})) {
      response.headers.set(key, value);
    }
  }

  const finalized = options?.skipCsrfCookie
    ? response
    : await attachCsrfCookie(forwardedRequest, response);
  if (
    hasNativeSessionHint(forwardedRequest) ||
    hasNativeHandoffQuery(forwardedRequest)
  ) {
    attachNativeSessionHint(finalized);
  }
  const withCors = attachCorsHeaders(forwardedRequest, finalized);
  if (isNativeOtpPath(pathname)) {
    return applyNativeOtpCorsHeaders(forwardedRequest, withCors);
  }
  return withCors;
}

/**
 * K-131: a person whose page loads are rate limited sees a readable page
 * (with Retry-After) instead of raw JSON. API callers keep the JSON body.
 */
function wantsHtml(request: NextRequest, pathname: string): boolean {
  if (pathname.startsWith("/api/")) return false;
  return (request.headers.get("accept") ?? "").includes("text/html");
}

const RATE_LIMITED_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Too many requests — Kaify AI</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#09090b;color:#e4e4e7;font:16px/1.5 system-ui,sans-serif;text-align:center;padding:24px}a{color:#6ee7b7}</style></head><body><main><h1>Too many requests</h1><p>Please wait a moment, then <a href="">try again</a>.</p></main></body></html>`;

function jsonDenied(
  request: NextRequest,
  pathname: string,
  body: Record<string, string>,
  status: number,
  extraHeaders?: Record<string, string>,
) {
  const response = new NextResponse(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...extraHeaders,
    },
  });
  if (isNativeOtpPath(pathname)) {
    return applyNativeOtpCorsHeaders(request, response);
  }
  return response;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const nativeOtp = isNativeOtpRequest(request, pathname);

  if (request.method === "OPTIONS" && nativeOtp) {
    return applyNativeOtpCorsHeaders(
      request,
      new NextResponse(null, { status: 204 }),
    );
  }

  if (
    pathname.startsWith("/api/") &&
    request.method === "OPTIONS" &&
    isAllowedOrigin(request)
  ) {
    return attachCorsHeaders(request, new NextResponse(null, { status: 204 }));
  }

  const publicAddress = publicPath(pathname);
  if (publicAddress) {
    // Our own rewrite, sent round through the proxy (server bound to another
    // host name): answer it, or the reader would be redirected in a circle.
    if (request.headers.has(WRITTEN_HEADER)) return NextResponse.next();
    const url = request.nextUrl.clone();
    url.pathname = publicAddress;
    return NextResponse.redirect(url, 308);
  }

  const ip = getClientIP(request);
  // Marketing/legal pages are statically prerendered (served from cache, no
  // per-request render), so they get a nonce-less policy. Product pages stay
  // dynamic and keep the strict per-request nonce policy.
  const staticPage = isMarketingPath(pathname);
  const nonce = staticPage ? "" : generateCspNonce();
  const requestId = crypto.randomUUID();
  const requestHeaders = new Headers(request.headers);
  const contentSecurityPolicy = buildContentSecurityPolicy(nonce || null, {
    legalEmbed: isLegalContentPath(pathname),
  });
  if (nonce) requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("x-request-id", requestId);
  // Next.js extracts the nonce for framework/page scripts from the request CSP.
  // The identical policy is added to the browser response in finalizeResponse.
  requestHeaders.set("Content-Security-Policy", contentSecurityPolicy);
  const forwardedRequest = new NextRequest(request.url, {
    headers: requestHeaders,
    method: request.method,
  });
  if (
    request.method === "OPTIONS" &&
    pathname.startsWith("/api/") &&
    isNativeShellOrigin(request.headers.get("origin"))
  ) {
    return finalizeResponse(
      forwardedRequest,
      nonce,
      requestId,
      pathname,
      contentSecurityPolicy,
      undefined,
      {
        skipSessionRefresh: true,
        response: new NextResponse(null, { status: 204 }),
      },
    );
  }
  if (isSuspiciousPath(pathname)) {
    logger.warn("middleware blocked suspicious path", { requestId, pathname, ip });
    return new NextResponse(null, { status: 404 });
  }

  // K-083: /pricing is server-rendered with its prices for browsers. The store
  // app never shows prices or an outside purchase link, so its WebView is sent
  // to sign-in before any HTML is painted.
  if (
    (pathname === "/pricing" || pathname.startsWith("/pricing/")) &&
    isKaifyAppUserAgent(request.headers.get("user-agent"))
  ) {
    return NextResponse.redirect(new URL(NATIVE_ENTRY_PATH, request.url));
  }

  if (
    pathname.startsWith("/api/") &&
    !pathname.startsWith("/api/webhooks/") &&
    !pathname.startsWith("/api/cron/") &&
    pathname !== "/api/health" &&
    pathname !== CSP_REPORT_PATH &&
    isLikelyBot(request) &&
    // Capacitor shells often omit/shorten UA; never 403 native OTP on bot heuristics.
    !nativeOtp
  ) {
    logger.warn("middleware blocked bot request", { requestId, pathname, ip });
    return jsonDenied(request, pathname, { error: "Access denied" }, 403);
  }

  if (
    pathname.startsWith("/api/") &&
    !pathname.startsWith("/api/webhooks/") &&
    pathname !== CSP_REPORT_PATH &&
    ["POST", "PUT", "DELETE", "PATCH"].includes(request.method) &&
    !isAllowedOrigin(request) &&
    !nativeOtp
  ) {
    logger.warn("middleware blocked cross-origin request", {
      requestId,
      method: request.method,
      pathname,
      ip,
    });
    return jsonDenied(request, pathname, { error: "Access denied" }, 403);
  }

  if (
    pathname === "/api/auth/session/native-complete" ||
    pathname === "/api/auth/session/native-consume"
  ) {
    return finalizeResponse(
      forwardedRequest,
      nonce,
      requestId,
      pathname,
      contentSecurityPolicy,
      undefined,
      { skipSessionRefresh: true },
    );
  }

  if (pathname === CSP_REPORT_PATH) {
    return finalizeResponse(
      forwardedRequest,
      nonce,
      requestId,
      pathname,
      contentSecurityPolicy,
      undefined,
      {
        skipSessionRefresh: true,
      },
    );
  }

  if (pathname.startsWith("/api/cron/") || pathname.startsWith("/api/webhooks/")) {
    return finalizeResponse(
      forwardedRequest,
      nonce,
      requestId,
      pathname,
      contentSecurityPolicy,
    );
  }

  // Anonymous marketing/legal: skip Redis rate limit + skip getUser() when no auth cookies.
  // K-119: and no CSRF Set-Cookie, so the prerendered HTML stays cacheable.
  // Anonymous routes need no CSRF token; sign-in pages set it.
  if (isMarketingPath(pathname) && !hasSupabaseAuthCookie(request)) {
    // The page comes in the reader's language, so nobody waits for its texts.
    const written = writtenPath(
      pathname,
      langFromRequest(request.cookies.get(LANG_COOKIE)?.value, request.headers.get("accept-language")),
    );
    if (written) forwardedRequest.headers.set(WRITTEN_HEADER, "1");
    const response = written
      ? NextResponse.rewrite(new URL(written + request.nextUrl.search, request.url), {
          request: { headers: forwardedRequest.headers },
        })
      : NextResponse.next({ request: { headers: forwardedRequest.headers } });
    response.headers.append("Vary", "Accept-Language, Cookie");
    // One address, many languages, and Next writes its own Vary over ours: no
    // shared cache may keep a copy. The server still answers from its own.
    response.headers.set("Cache-Control", "private, no-cache");
    return finalizeResponse(
      forwardedRequest,
      nonce,
      requestId,
      pathname,
      contentSecurityPolicy,
      undefined,
      {
        skipSessionRefresh: true,
        skipCsrfCookie: true,
        response,
      },
    );
  }

  // Guest product routes: send to login (cookie presence only — not a security check).
  // Native WebView often cannot attach httpOnly auth cookies after OTP; the
  // first-party hint cookie lets /welcome render while Bearer hydrates session.
  if (
    isProtectedProductPath(pathname) &&
    !pathname.startsWith("/api/") &&
    !hasSupabaseAuthCookie(request) &&
    !hasNativeSessionHint(request) &&
    !hasNativeHandoffQuery(request)
  ) {
    const login = request.nextUrl.clone();
    login.pathname = "/login";
    login.search = "";
    login.searchParams.set("next", pathname);
    return NextResponse.redirect(login);
  }

  const bucket = getRateLimitBucket(pathname);
  const config = RATE_LIMIT_CONFIG[bucket];
  const rateLimit = await checkRateLimit(
    `${bucket}:${ip}`,
    config,
    RATE_LIMIT_SOFT,
  );

  if (!rateLimit.allowed) {
    logger.warn("middleware rate limit exceeded", { requestId, bucket, ip });
    if (wantsHtml(request, pathname)) {
      return new NextResponse(RATE_LIMITED_HTML, {
        status: 429,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
          "Retry-After": String(Math.ceil(rateLimit.resetMs / 1000)),
        },
      });
    }
    return jsonDenied(
      request,
      pathname,
      { error: "Too many requests. Please try again later." },
      429,
      {
        "Retry-After": String(Math.ceil(rateLimit.resetMs / 1000)),
        "X-RateLimit-Limit": String(rateLimit.limit),
        "X-RateLimit-Remaining": String(rateLimit.remaining),
      },
    );
  }

  return finalizeResponse(
    forwardedRequest,
    nonce,
    requestId,
    pathname,
    contentSecurityPolicy,
    { limit: rateLimit.limit, remaining: rateLimit.remaining },
    pathname === "/api/health" ||
    hasNativeSessionHint(request) ||
    hasNativeHandoffQuery(request)
      ? { skipSessionRefresh: true }
      : undefined,
  );
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|mediapipe/|demos/|marketing/|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
