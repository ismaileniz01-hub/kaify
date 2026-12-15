import { supabase } from "./session";
import { NATIVE_CLIENT_VERSION } from "./client-version";
import {
  CONSENT_TYPES,
  PRIVACY_VERSION,
  TERMS_VERSION,
} from "@/lib/legal/constants";
import { planEndIsLive } from "@/lib/billing/entitlement-window";

export type NativeProfile = {
  id: string;
  tier?: string | null;
  tierStartedAt?: string | null;
  tierExpiresAt?: string | null;
  subscriptionCanceled?: boolean;
  onboardingStatus?: string;
};

const SESSION_READ_MS = 1_500;

async function accessToken(explicit?: string): Promise<string> {
  const direct = explicit?.trim() ?? "";
  if (direct) return direct;

  // WKWebView navigator.locks can hang getSession forever — never block login.
  const result = await Promise.race([
    supabase.auth.getSession(),
    new Promise<null>((resolve) => {
      window.setTimeout(() => resolve(null), SESSION_READ_MS);
    }),
  ]);
  const token =
    result && "data" in result
      ? result.data.session?.access_token?.trim() ?? ""
      : "";
  if (!token) {
    throw new Error("Your session expired. Please sign in again.");
  }
  return token;
}

export async function nativeApi(
  path: string,
  init: RequestInit = {},
  bearerToken?: string,
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${await accessToken(bearerToken)}`);
  headers.set("X-Client-Version", NATIVE_CLIENT_VERSION);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(`${__KAIFY_API_BASE__}${path}`, {
    ...init,
    headers,
  });
  if (response.status === 401 && !bearerToken) {
    await supabase.auth.refreshSession();
  }
  return response;
}

export function profileHasPaidAccess(
  profile: NativeProfile | null,
  now = Date.now(),
): boolean {
  if (!profile?.tier || !profile.tierStartedAt) return false;
  return planEndIsLive(profile.tierExpiresAt, now);
}

/** The member canceled and the paid time is over (not a late payment). */
export function profilePlanCanceled(
  profile: NativeProfile | null,
  now = Date.now(),
): boolean {
  return Boolean(profile?.subscriptionCanceled) && !profileHasPaidAccess(profile, now);
}

export async function loadProfile(
  bearerToken?: string,
): Promise<NativeProfile | null> {
  const response = await nativeApi("/api/v1/profile", {}, bearerToken);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Could not load your account.");
  const body = (await response.json()) as {
    data?: NativeProfile | { profile?: NativeProfile };
  };
  if (body.data && "profile" in body.data) return body.data.profile ?? null;
  return (body.data as NativeProfile | undefined) ?? null;
}

export async function recordNativeSignupConsents(): Promise<void> {
  for (const consentType of [
    CONSENT_TYPES.TERMS_PRIVACY,
    CONSENT_TYPES.AI_HEALTH,
  ]) {
    const response = await nativeApi("/api/v1/consent", {
      method: "POST",
      headers: { "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify({
        consentType,
        metadata: {
          source: "native_signup",
          termsVersion: TERMS_VERSION,
          privacyVersion: PRIVACY_VERSION,
        },
      }),
    });
    if (!response.ok) {
      throw new Error("Your consent choices could not be saved.");
    }
  }
}
