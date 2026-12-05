import { createHmac, timingSafeEqual } from "crypto";
import { type NextRequest, type NextResponse } from "next/server";
import { ApiError } from "@/lib/api/errors";
import { resolveServerAuth } from "@/lib/supabase/server";
import { assertAal2IfEnrolled } from "@/lib/auth/mfa-server";
import { decodeJwtPayload } from "@/lib/auth/session-max-age";

export const STEP_UP_COOKIE = "kaify_stepup";
/** Fresh login or OTP step-up is valid for this long. */
export const STEP_UP_TTL_MS = 10 * 60 * 1000;

function isDeployedRuntime(): boolean {
  return (
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL_ENV === "production" ||
    process.env.VERCEL_ENV === "preview"
  );
}

function stepUpSecret(): string {
  const secret = process.env.CSRF_SECRET?.trim() || "";
  if (secret && !secret.includes("your_")) return secret;
  if (isDeployedRuntime()) {
    throw new Error("CSRF_SECRET is required for step-up cookies");
  }
  return "dev-csrf-insecure";
}

function sign(payload: string): string {
  return createHmac("sha256", stepUpSecret()).update(payload).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/** Mint a short-lived step-up token bound to the user id. */
export function mintStepUpToken(userId: string, now = Date.now()): string {
  const exp = now + STEP_UP_TTL_MS;
  const payload = `${userId}.${exp}`;
  return `${payload}.${sign(payload)}`;
}

export function verifyStepUpToken(
  token: string,
  userId: string,
  now = Date.now(),
): boolean {
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [uid, expRaw, sig] = parts;
  if (!uid || !expRaw || !sig) return false;
  if (uid !== userId) return false;
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || exp < now) return false;
  const payload = `${uid}.${expRaw}`;
  return safeEqual(sig, sign(payload));
}

export function readStepUpCookie(request: NextRequest): string | undefined {
  return request.cookies.get(STEP_UP_COOKIE)?.value;
}

export function hasValidStepUpCookie(
  request: NextRequest,
  userId: string,
): boolean {
  const token = readStepUpCookie(request);
  if (!token) return false;
  return verifyStepUpToken(token, userId);
}

export function attachStepUpCookie(
  response: NextResponse,
  userId: string,
): NextResponse {
  response.cookies.set(STEP_UP_COOKIE, mintStepUpToken(userId), {
    httpOnly: true,
    sameSite: "strict",
    secure: isDeployedRuntime(),
    path: "/",
    maxAge: Math.floor(STEP_UP_TTL_MS / 1000),
  });
  return response;
}

/**
 * True when THIS session signed in within the step-up window. The time comes
 * from the session token's `amr` entries, not the account's last_sign_in_at,
 * which a sign-in on any other device would refresh (K-091).
 */
function hasFreshSignIn(accessToken: string): boolean {
  // GoTrue validated this exact token in resolveServerAuth, so its claims hold.
  const claims = decodeJwtPayload(accessToken);
  const amr: unknown[] = Array.isArray(claims?.amr) ? claims.amr : [];
  const signedInAt = Math.max(
    0,
    ...amr.map((entry) => {
      const ts = (entry as { timestamp?: unknown } | null)?.timestamp;
      return typeof ts === "number" && Number.isFinite(ts) ? ts : 0;
    }),
  );
  if (signedInAt <= 0) return false;
  return Date.now() - signedInAt * 1000 <= STEP_UP_TTL_MS;
}

/**
 * Destructive / export step-up:
 * - MFA enrolled → AAL2 required
 * - Otherwise → recent sign-in OR valid step-up OTP cookie
 */
export async function requireSensitiveActionAuth(
  user: { id: string },
  request: NextRequest,
): Promise<void> {
  // K-050: one GoTrue call gives the token, its claims and the factors.
  const auth = await resolveServerAuth();
  if (!auth || auth.id !== user.id) {
    throw new ApiError("FORBIDDEN", "Could not verify the MFA status.");
  }
  assertAal2IfEnrolled(auth);
  if (auth.verifiedTotp) {
    // AAL2 already enforced above.
    return;
  }

  if (hasValidStepUpCookie(request, user.id)) return;
  if (hasFreshSignIn(auth.accessToken)) return;

  throw new ApiError(
    "STEP_UP_REQUIRED",
    "This action requires email verification.",
    { reason: "STEP_UP_REQUIRED" },
  );
}
