/**
 * K-065 / K-053: health and AI routes must refuse a user who has not given
 * the health + AI consent (GDPR Art. 9, KVKK m.6). This used to be checked
 * by grepping route files for `requireAiConsent: true`; it now calls every
 * route (and its /api/v1 twin) as a signed-in user without that consent and
 * checks that the request is refused before the handler reaches the database.
 */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";

const h = vi.hoisted(() => ({ consentChecks: [] as string[], databaseReached: 0 }));

vi.mock("@/lib/api/auth-guard", () => ({
  requireUser: async () => ({ id: "44444444-4444-4444-8444-444444444444", email: "member@example.com" }),
}));
vi.mock("@/lib/api/rate-guard", () => ({
  enforceUserRateLimit: async () => undefined,
  enforcePublicRateLimit: async () => undefined,
}));
vi.mock("@/lib/services/consent.service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/services/consent.service")>()),
  assertConsent: async (_userId: string, type: string) => {
    h.consentChecks.push(type);
    if (type === "ai_health") throw new ApiError("FORBIDDEN", "consent required");
  },
}));
vi.mock("@/lib/billing/entitlement", () => ({ assertActiveEntitlement: async () => undefined }));
vi.mock("@/lib/api/ai-guard", () => ({ assertAiAvailable: async () => undefined }));
vi.mock("@/lib/ai/daily-cost-cap", () => ({
  assertPlatformDailyAiBudget: async () => undefined,
}));
function unreachableDatabase() {
  return new Proxy(
    {},
    {
      get() {
        h.databaseReached += 1;
        throw new Error("handler reached the database without consent");
      },
    },
  );
}
vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabaseClient: () => unreachableDatabase() }));
vi.mock("@/lib/supabase/server", () => ({ createServerSupabaseClient: async () => unreachableDatabase() }));

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- route modules differ in their context arg
type Handler = (req: NextRequest, ctx: any) => Promise<Response>;

const ROUTES: Array<{ name: string; load: () => Promise<{ POST: Handler }>; v1?: () => Promise<{ POST: Handler }>; dynamic?: boolean }> = [
  { name: "/api/onboarding", load: () => import("@/app/api/onboarding/route"), v1: () => import("@/app/api/v1/onboarding/route") },
  { name: "/api/health/steps", load: () => import("@/app/api/health/steps/route"), v1: () => import("@/app/api/v1/health/steps/route") },
  { name: "/api/health/sync-token", load: () => import("@/app/api/health/sync-token/route") },
  { name: "/api/analytics/workout-log", load: () => import("@/app/api/analytics/workout-log/route"), v1: () => import("@/app/api/v1/analytics/workout-log/route") },
  { name: "/api/workout/session", load: () => import("@/app/api/workout/session/route"), v1: () => import("@/app/api/v1/workout/session/route") },
  { name: "/api/analytics/confirm", load: () => import("@/app/api/analytics/confirm/route"), v1: () => import("@/app/api/v1/analytics/confirm/route") },
  { name: "/api/chat/[coachId]", load: () => import("@/app/api/chat/[coachId]/route"), dynamic: true },
  { name: "/api/chat/[coachId]/analyze", load: () => import("@/app/api/chat/[coachId]/analyze/route"), dynamic: true },
  { name: "/api/chat/team", load: () => import("@/app/api/chat/team/route") },
];

function request(name: string): NextRequest {
  return new NextRequest(`https://kaifyai.org${name.replace("[coachId]", "maya")}`, {
    method: "POST",
    headers: { authorization: "Bearer test-token", "content-type": "application/json" },
    body: JSON.stringify({ message: "hi", steps: 1000, weightKg: 80 }),
  });
}

beforeEach(() => {
  h.consentChecks = [];
  h.databaseReached = 0;
});

// Route modules import a lot; the first import is slow under coverage.
describe("health and AI routes refuse users without health consent (K-065)", { timeout: 30_000 }, () => {
  it.each(ROUTES.map((r) => [r.name, r] as const))("%s answers 403 and never touches the database", async (name, route) => {
    const { POST } = await route.load();
    const res = await POST(request(name), route.dynamic ? { params: Promise.resolve({ coachId: "maya" }) } : undefined);

    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe("FORBIDDEN");
    expect(h.consentChecks).toContain("ai_health");
    expect(h.databaseReached).toBe(0);
  });

  it.each(ROUTES.filter((r) => r.v1).map((r) => [r.name, r] as const))("/api/v1 twin of %s is the same gated handler", async (_name, route) => {
    const [original, v1] = await Promise.all([route.load(), route.v1!()]);
    expect(v1.POST).toBe(original.POST);
  });
});
