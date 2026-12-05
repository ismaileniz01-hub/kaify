/**
 * K-050: every API request made 2-3 serial GoTrue `/user` calls (middleware
 * getUser, getServerAuthUser, listFactors, AAL lookup). Now the route makes
 * one, the middleware none, and MFA still holds (K-002 behaviour kept).
 *
 * Real auth-js + real lib code; only the network and Next headers are mocked.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const SUPABASE_URL = "https://single-call.supabase.co";
const USER_ID = "11111111-2222-3333-4444-555555555555";

let authorization: string | null = null;
const cookieJar = new Map<string, string>();

vi.mock("next/headers", () => ({
  headers: async () => new Headers(authorization ? { authorization } : {}),
  cookies: async () => ({
    getAll: () => [...cookieJar].map(([name, value]) => ({ name, value })),
    set: () => {},
  }),
}));

import { NextRequest } from "next/server";
import { requireUser } from "@/lib/api/auth-guard";
import { requireSensitiveActionAuth } from "@/lib/auth/step-up";
import { updateSupabaseSession } from "@/lib/supabase/middleware";

const b64url = (value: string) => Buffer.from(value).toString("base64url");

function token(aal: "aal1" | "aal2", signedInSecondsAgo = 0): string {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = b64url(
    JSON.stringify({
      sub: USER_ID,
      aud: "authenticated",
      role: "authenticated",
      aal,
      amr: [{ method: "otp", timestamp: now - signedInSecondsAgo }],
      exp: now + 3600,
      iat: now,
      session_id: "s1",
    }),
  );
  return `${header}.${payload}.${b64url("sig")}`;
}

function gotrueUser(verifiedTotp: boolean) {
  const now = new Date().toISOString();
  return {
    id: USER_ID,
    aud: "authenticated",
    role: "authenticated",
    email: "one@example.com",
    app_metadata: {},
    user_metadata: {},
    created_at: now,
    factors: verifiedTotp
      ? [{ id: "f1", factor_type: "totp", status: "verified", created_at: now, updated_at: now }]
      : [],
  };
}

const COOKIE = "sb-single-call-auth-token";
function cookieValue(accessToken: string, verifiedTotp: boolean): string {
  const session = {
    access_token: accessToken,
    refresh_token: "r1",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: gotrueUser(verifiedTotp),
  };
  return `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
}

let userCalls = 0;
let verifiedTotp = true;

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", SUPABASE_URL);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key-for-tests");
  authorization = null;
  cookieJar.clear();
  userCalls = 0;
  verifiedTotp = true;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.endsWith("/auth/v1/user")) {
        userCalls += 1;
        return new Response(JSON.stringify(gotrueUser(verifiedTotp)), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response("{}", { status: 404 });
    }),
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("one GoTrue /user call per API request (K-050)", () => {
  it("Bearer + verified TOTP at aal2: one call, allowed", async () => {
    authorization = `Bearer ${token("aal2")}`;
    await expect(requireUser()).resolves.toEqual({ id: USER_ID, email: "one@example.com" });
    expect(userCalls).toBe(1);
  });

  it("cookie session + verified TOTP at aal2: one call, allowed", async () => {
    cookieJar.set(COOKIE, cookieValue(token("aal2"), true));
    await expect(requireUser()).resolves.toMatchObject({ id: USER_ID });
    expect(userCalls).toBe(1);
  });

  it("still refuses aal1 when TOTP is verified (K-002)", async () => {
    authorization = `Bearer ${token("aal1")}`;
    await expect(requireUser()).rejects.toMatchObject({ code: "FORBIDDEN" });
    cookieJar.set(COOKIE, cookieValue(token("aal1"), true));
    authorization = null;
    await expect(requireUser()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("no TOTP: aal1 is fine, still one call", async () => {
    verifiedTotp = false;
    authorization = `Bearer ${token("aal1")}`;
    await expect(requireUser()).resolves.toMatchObject({ id: USER_ID });
    expect(userCalls).toBe(1);
  });

  it("a sensitive action needs only one more call", async () => {
    verifiedTotp = false;
    authorization = `Bearer ${token("aal1", 30)}`;
    const request = { cookies: { get: () => undefined } } as unknown as NextRequest;
    await expect(requireSensitiveActionAuth({ id: USER_ID }, request)).resolves.toBeUndefined();
    expect(userCalls).toBe(1);
  });

  it("middleware refreshes cookies without calling GoTrue for a valid session", async () => {
    const request = new NextRequest("https://kaifyai.org/api/v1/profile", {
      headers: { cookie: `${COOKIE}=${cookieValue(token("aal1"), false)}` },
    });
    await updateSupabaseSession(request);
    expect(userCalls).toBe(0);
  });
});
