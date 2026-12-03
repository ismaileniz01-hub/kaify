/**
 * K-002: a user with verified TOTP must not reach AAL2-gated routes with an
 * aal1 token, whether the token arrives as a cookie session or as
 * `Authorization: Bearer` (the web client sends Bearer by default).
 *
 * Real auth-js + real lib code; only the network and Next headers are mocked.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const SUPABASE_URL = "https://mfa-test.supabase.co";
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

import type { NextRequest } from "next/server";
import { requireMfaIfEnrolled } from "@/lib/auth/mfa-server";
import { requireSensitiveActionAuth } from "@/lib/auth/step-up";

function b64url(value: string): string {
  return Buffer.from(value).toString("base64url");
}

/** Unsigned-looking HS256 token: getUser() (mocked GoTrue) is what vouches for it. */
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
  return {
    id: USER_ID,
    aud: "authenticated",
    role: "authenticated",
    email: "mfa@example.com",
    last_sign_in_at: new Date().toISOString(),
    app_metadata: {},
    user_metadata: {},
    created_at: new Date().toISOString(),
    factors: verifiedTotp
      ? [
          {
            id: "f1",
            factor_type: "totp",
            status: "verified",
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        ]
      : [],
  };
}

function setCookieSession(accessToken: string, verifiedTotp: boolean) {
  const session = {
    access_token: accessToken,
    refresh_token: "r1",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: gotrueUser(verifiedTotp),
  };
  cookieJar.set("sb-mfa-test-auth-token", `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`);
}

describe("requireMfaIfEnrolled (K-002)", () => {
  let verifiedTotp = true;

  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", SUPABASE_URL);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key-for-tests");
    authorization = null;
    cookieJar.clear();
    verifiedTotp = true;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input instanceof Request ? input.url : input);
        if (url.endsWith("/auth/v1/user")) {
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

  it("rejects an aal1 Bearer token when TOTP is verified", async () => {
    authorization = `Bearer ${token("aal1")}`;
    await expect(requireMfaIfEnrolled()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("allows an aal2 Bearer token when TOTP is verified", async () => {
    authorization = `Bearer ${token("aal2")}`;
    await expect(requireMfaIfEnrolled()).resolves.toBeUndefined();
  });

  it("rejects an aal1 cookie session when TOTP is verified", async () => {
    setCookieSession(token("aal1"), true);
    await expect(requireMfaIfEnrolled()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("allows an aal2 cookie session when TOTP is verified", async () => {
    setCookieSession(token("aal2"), true);
    await expect(requireMfaIfEnrolled()).resolves.toBeUndefined();
  });

  it("allows aal1 when no TOTP factor is verified", async () => {
    verifiedTotp = false;
    authorization = `Bearer ${token("aal1")}`;
    await expect(requireMfaIfEnrolled()).resolves.toBeUndefined();
  });
});

describe("requireSensitiveActionAuth fresh sign-in (K-091)", () => {
  const noStepUpCookie = { cookies: { get: () => undefined } } as unknown as NextRequest;

  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", SUPABASE_URL);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key-for-tests");
    cookieJar.clear();
    // The account signed in just now (on another device): last_sign_in_at is fresh.
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input instanceof Request ? input.url : input);
        if (url.endsWith("/auth/v1/user")) {
          return new Response(JSON.stringify(gotrueUser(false)), {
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

  it("does not count another device's sign-in as this session's", async () => {
    authorization = `Bearer ${token("aal1", 60 * 60)}`;
    await expect(requireSensitiveActionAuth({ id: USER_ID }, noStepUpCookie)).rejects.toMatchObject({
      code: "STEP_UP_REQUIRED",
    });
  });

  it("accepts a session that itself signed in moments ago", async () => {
    authorization = `Bearer ${token("aal1", 30)}`;
    await expect(requireSensitiveActionAuth({ id: USER_ID }, noStepUpCookie)).resolves.toBeUndefined();
  });
});
