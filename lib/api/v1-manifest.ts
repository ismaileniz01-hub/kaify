/** Stable v1 public API surface (Architecture Faz 4). */

/**
 * K-107: when v1 shipped (2026-07-05), as an RFC 9745 Deprecation date.
 * No Sunset: the web and native clients still call the legacy paths, so a
 * removal date would be false.
 */
export const API_V1_DEPRECATED_AT = "@1783209600";

/** Paths excluded from legacy deprecation headers. */
export const API_LEGACY_EXCLUDED_PREFIXES = [
  "/api/v1/",
  "/api/cron/",
  "/api/admin/",
  "/api/webhooks/",
  "/api/auth/",
  "/api/health", // liveness probe (exact + /steps handled via v1)
  "/api/waitlist",
  "/api/subscribe",
  "/api/events",
  "/api/public/",
] as const;

/** Canonical v1 routes — keep in sync with tests/architecture/v1-routes.test.ts */
export const API_V1_ROUTES = [
  "/api/v1/check-in",
  "/api/v1/session",
  "/api/v1/session/devices",
  "/api/v1/profile",
  "/api/v1/profile/export",
  "/api/v1/profile/avatar",
  "/api/v1/billing/native-checkout",
  "/api/v1/chat/[coachId]",
  "/api/v1/chat/[coachId]/analyze",
  "/api/v1/chat/messages/[messageId]",
  "/api/v1/chat/messages/delete",
  "/api/v1/chat/messages/feedback",
  "/api/v1/chat/team",
  "/api/v1/streak",
  "/api/v1/streak/rewards",
  "/api/v1/gems",
  "/api/v1/gems/purchases/sync",
  "/api/v1/market",
  "/api/v1/market/purchase",
  "/api/v1/market/chest",
  "/api/v1/market/freezies",
  "/api/v1/market/icons",
  "/api/v1/analytics",
  "/api/v1/analytics/confirm",
  "/api/v1/analytics/goals",
  "/api/v1/analytics/pending",
  "/api/v1/analytics/workout-log",
  "/api/v1/settings",
  "/api/v1/onboarding",
  "/api/v1/onboarding/basics",
  "/api/v1/events",
  "/api/v1/billing/status",
  "/api/v1/usage",
  "/api/v1/kai",
  "/api/v1/home",
  "/api/v1/notifications",
  "/api/v1/messages",
  "/api/v1/referral",
  "/api/v1/referral/claim",
  "/api/v1/support",
  "/api/v1/health/steps",
  "/api/v1/consent",
  "/api/v1/leaderboard/global",
  "/api/v1/leaderboard/country",
  "/api/v1/push/subscribe",
  "/api/v1/push/native",
  "/api/v1/workout/plan",
  "/api/v1/workout/session",
  "/api/v1/workout/swap",
] as const;

export function isLegacyPublicApi(pathname: string): boolean {
  if (!pathname.startsWith("/api/")) return false;
  for (const prefix of API_LEGACY_EXCLUDED_PREFIXES) {
    if (pathname.startsWith(prefix)) return false;
  }
  return true;
}

function matchesRoute(pattern: string, path: string): boolean {
  const a = pattern.split("/");
  const b = path.split("/");
  return a.length === b.length && a.every((part, i) => /^\[.+\]$/.test(part) || part === b[i]);
}

/** The v1 path that replaces a legacy path, or null when there is none. */
export function v1SuccessorPath(pathname: string): string | null {
  const candidate = pathname.replace(/^\/api\//, "/api/v1/").replace(/\/+$/, "");
  return API_V1_ROUTES.some((route) => matchesRoute(route, candidate)) ? candidate : null;
}

/**
 * Deprecation headers for a legacy path with a v1 successor, pointing at that
 * successor. Paths without one get none (K-107: every path used to point at
 * /api/v1/profile).
 */
export function legacyApiDeprecationHeaders(pathname: string): Record<string, string> | null {
  const successor = v1SuccessorPath(pathname);
  if (!successor) return null;
  return {
    Deprecation: API_V1_DEPRECATED_AT,
    Link: `<${successor}>; rel="successor-version"`,
  };
}
