import { headers } from "next/headers";
import { ApiError } from "@/lib/api/errors";
import { createServerSupabaseClient } from "@/lib/supabase/server";

function hasVerifiedTotp(
  factors: Awaited<
    ReturnType<
      Awaited<ReturnType<typeof createServerSupabaseClient>>["auth"]["mfa"]["listFactors"]
    >
  >["data"],
): boolean {
  return (factors?.totp ?? []).some((f) => f.status === "verified");
}

/** The access token of this request: the Bearer header, else the cookie session's. */
export async function requestAccessToken(
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>,
): Promise<string | null> {
  const authorization = (await headers()).get("authorization");
  if (authorization?.toLowerCase().startsWith("bearer ")) {
    const token = authorization.slice(7).trim();
    return token || null;
  }
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

/**
 * When the user has enrolled TOTP, require AAL2 for API access.
 * Fail-closed if MFA state cannot be read.
 *
 * The level is read from this request's own token (Bearer or cookie) and
 * GoTrue vouches for that token. A Bearer request has no client session, so
 * the no-argument form would return null/null and let aal1 through (K-002).
 */
export async function requireMfaIfEnrolled(): Promise<void> {
  const supabase = await createServerSupabaseClient();

  const { data: factors, error: factorsError } =
    await supabase.auth.mfa.listFactors();
  if (factorsError) {
    throw new ApiError("FORBIDDEN", "MFA durumu doğrulanamadı.");
  }

  if (!hasVerifiedTotp(factors)) {
    return;
  }

  const token = await requestAccessToken(supabase);
  if (!token) {
    throw new ApiError("FORBIDDEN", "MFA doğrulaması gerekli.");
  }

  const { data: aal, error: aalError } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel(token);
  if (aalError || !aal) {
    throw new ApiError("FORBIDDEN", "MFA doğrulaması gerekli.");
  }

  // A verified factor means AAL2 is required: anything else, null included, is refused.
  if (aal.currentLevel !== "aal2") {
    throw new ApiError(
      "FORBIDDEN",
      "Bu işlem için MFA doğrulaması gerekir.",
    );
  }
}

/** @deprecated Import from `@/lib/auth/step-up` — kept for domain re-exports. */
export { requireSensitiveActionAuth } from "@/lib/auth/step-up";
