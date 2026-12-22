import { ApiError } from "@/lib/api/errors";
import { decodeJwtPayload } from "@/lib/auth/session-max-age";
import { resolveServerAuth, type ServerAuth } from "@/lib/supabase/server";

/**
 * When the user has enrolled TOTP, require AAL2 for API access.
 *
 * `auth` comes from resolveServerAuth: GoTrue validated exactly this token in
 * the same request, so its `aal` claim is trusted and the factors came with
 * that response (K-050: no extra `/user` calls). The level is read from this
 * request's own token, Bearer or cookie (K-002).
 */
export function assertAal2IfEnrolled(auth: Pick<ServerAuth, "accessToken" | "verifiedTotp">): void {
  if (!auth.verifiedTotp) {
    return;
  }
  // A verified factor means AAL2 is required: anything else, missing included, is refused.
  if (decodeJwtPayload(auth.accessToken)?.aal !== "aal2") {
    throw new ApiError(
      "FORBIDDEN",
      "This action requires MFA verification.",
    );
  }
}

/**
 * Standalone form for guards that did not resolve the user themselves.
 * Fail-closed: no validated session means the MFA state cannot be read.
 */
export async function requireMfaIfEnrolled(): Promise<void> {
  const auth = await resolveServerAuth();
  if (!auth) {
    throw new ApiError("FORBIDDEN", "Could not verify the MFA status.");
  }
  assertAal2IfEnrolled(auth);
}

/** @deprecated Import from `@/lib/auth/step-up` — kept for domain re-exports. */
export { requireSensitiveActionAuth } from "@/lib/auth/step-up";

/** Break-glass for a lost authenticator: ADMIN_TOTP_OPTIONAL=1, then remove it. */
function adminTotpOptional(): boolean {
  return process.env.ADMIN_TOTP_OPTIONAL === "1";
}

/**
 * Admin access always needs an authenticator app: the hub can message every
 * member and hand out gems, and the operator password alone can leak. The
 * reason tells the hub whether to set the app up or only to verify with it.
 */
export function assertAdminMfa(
  auth: Pick<ServerAuth, "accessToken" | "verifiedTotp"> | null,
): void {
  if (auth && !auth.verifiedTotp) {
    if (adminTotpOptional()) return;
    throw new ApiError("STEP_UP_REQUIRED", "Set up an authenticator app to use the Admin Hub.", {
      reason: "mfa_enroll_required",
    });
  }
  if (!auth || decodeJwtPayload(auth.accessToken)?.aal !== "aal2") {
    throw new ApiError("STEP_UP_REQUIRED", "Verify with your authenticator app first.", {
      reason: "mfa_required",
    });
  }
}

export async function requireAdminMfa(): Promise<void> {
  assertAdminMfa(await resolveServerAuth());
}
