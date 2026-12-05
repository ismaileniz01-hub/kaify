import { assertAal2IfEnrolled } from "@/lib/auth/mfa-server";
import { resolveServerAuth } from "@/lib/supabase/server";
import { ApiError } from "@/lib/api/errors";

export type AuthedUser = {
  id: string;
  email: string | undefined;
};

export type RequireUserOptions = {
  /** Skip MFA AAL2 check (e.g. pre-MFA bootstrap — use sparingly). */
  skipMfa?: boolean;
  /** Enables validated bearer sessions for packaged native clients. */
  request?: Request;
};

/**
 * Resolves the authenticated user for the current request.
 * Throws ApiError(401) when there is no valid session.
 * Enrolled MFA users must be at AAL2 (fail-closed on MFA lookup errors).
 */
export async function requireUser(
  options?: RequireUserOptions,
): Promise<AuthedUser> {
  // K-050: the user, token and factors come from one GoTrue call.
  const auth = await resolveServerAuth(options?.request);

  if (!auth) {
    throw new ApiError("UNAUTHORIZED", "You must sign in for this action.");
  }

  if (!options?.skipMfa) {
    assertAal2IfEnrolled(auth);
  }

  return { id: auth.id, email: auth.email };
}
