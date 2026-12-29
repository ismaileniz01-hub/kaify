import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { ApiError } from "@/lib/api/errors";
import { CONSENT_REQUIRED_REASON } from "@/lib/legal/consent-prompt";
import {
  type ConsentType,
  CONSENT_TYPES,
  consentPolicyVersion,
} from "@/lib/legal/constants";

export type ConsentRecordInput = {
  userId: string;
  consentType: ConsentType;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown>;
};

export type ConsentStatus = {
  termsPrivacy: boolean;
  aiHealth: boolean;
  photoAnalysis: boolean;
  pushNotifications: boolean;
};

const REVOKABLE_TYPES: ConsentType[] = [
  CONSENT_TYPES.AI_HEALTH,
  CONSENT_TYPES.PHOTO_ANALYSIS,
  CONSENT_TYPES.PUSH_NOTIFICATIONS,
];

export function isRevocableConsentType(type: ConsentType): boolean {
  return REVOKABLE_TYPES.includes(type);
}

/** Records an explicit consent event (service-role insert). */
export async function recordConsent(input: ConsentRecordInput): Promise<void> {
  const admin = createAdminSupabaseClient();
  const db = admin as unknown as SupabaseClient;
  const policyVersion = consentPolicyVersion(input.consentType);

  const { error } = await db.from("consent_records").insert({
    user_id: input.userId,
    consent_type: input.consentType,
    policy_version: policyVersion,
    ip_address: input.ipAddress ?? null,
    user_agent: input.userAgent ?? null,
    metadata: input.metadata ?? {},
  });

  if (error) {
    throw new ApiError("INTERNAL_ERROR", "Could not create the consent record.");
  }
}

/** Records consent withdrawal (GDPR Art. 7(3)). */
export async function revokeConsent(input: ConsentRecordInput): Promise<void> {
  if (!isRevocableConsentType(input.consentType)) {
    throw new ApiError("VALIDATION_ERROR", "This consent type cannot be withdrawn.");
  }

  const admin = createAdminSupabaseClient();
  const db = admin as unknown as SupabaseClient;
  const policyVersion = consentPolicyVersion(input.consentType);

  const { error } = await db.from("consent_revocations").insert({
    user_id: input.userId,
    consent_type: input.consentType,
    policy_version: policyVersion,
    ip_address: input.ipAddress ?? null,
    user_agent: input.userAgent ?? null,
    metadata: input.metadata ?? {},
  });

  if (error) {
    throw new ApiError("INTERNAL_ERROR", "Could not record the consent withdrawal.");
  }
}

async function hasActiveConsent(
  userId: string,
  consentType: ConsentType,
  client?: SupabaseClient,
): Promise<boolean> {
  // K-055: runs for the signed-in caller on every gated route; read under RLS.
  const db = client ?? ((await createServerSupabaseClient()) as unknown as SupabaseClient);
  const expectedVersion = consentPolicyVersion(consentType);

  const { data: consent, error: consentError } = await db
    .from("consent_records")
    .select("accepted_at")
    .eq("user_id", userId)
    .eq("consent_type", consentType)
    .eq("policy_version", expectedVersion)
    .order("accepted_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (consentError) {
    throw new ApiError("INTERNAL_ERROR", "Could not read the consent status.");
  }
  if (!consent) return false;

  const { data: revocation, error: revokeError } = await db
    .from("consent_revocations")
    .select("revoked_at")
    .eq("user_id", userId)
    .eq("consent_type", consentType)
    .eq("policy_version", expectedVersion)
    .gt("revoked_at", consent.accepted_at)
    .order("revoked_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (revokeError) {
    throw new ApiError("INTERNAL_ERROR", "Could not read the consent status.");
  }

  return !revocation;
}

export async function getConsentStatus(userId: string): Promise<ConsentStatus> {
  const [termsPrivacy, aiHealth, photoAnalysis, pushNotifications] = await Promise.all([
    hasActiveConsent(userId, CONSENT_TYPES.TERMS_PRIVACY),
    hasActiveConsent(userId, CONSENT_TYPES.AI_HEALTH),
    hasActiveConsent(userId, CONSENT_TYPES.PHOTO_ANALYSIS),
    hasActiveConsent(userId, CONSENT_TYPES.PUSH_NOTIFICATIONS),
  ]);

  return { termsPrivacy, aiHealth, photoAnalysis, pushNotifications };
}

export async function assertConsent(
  userId: string,
  consentType: ConsentType,
): Promise<void> {
  const ok = await hasActiveConsent(userId, consentType);
  if (!ok) {
    throw new ApiError(
      "FORBIDDEN",
      consentType === CONSENT_TYPES.AI_HEALTH || consentType === CONSENT_TYPES.PHOTO_ANALYSIS
        ? "Consent to AI processing of health data is required."
        : "Acceptance of the Terms and Privacy Policy is required.",
      { reason: CONSENT_REQUIRED_REASON, consentType },
    );
  }
}

/**
 * Consent check for calls that carry no user session, such as the background
 * step upload, which proves the user with a device sync token instead. Reads
 * with the service role, scoped to that one user.
 */
export async function hasActiveConsentAsService(
  userId: string,
  consentType: ConsentType,
): Promise<boolean> {
  return hasActiveConsent(userId, consentType, createAdminSupabaseClient() as SupabaseClient);
}
