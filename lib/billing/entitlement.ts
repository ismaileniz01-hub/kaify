import { ApiError } from "@/lib/api/errors";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export {
  entitlementIsActive,
  planEndIsLive,
  RENEWAL_GRACE_MS,
  type EntitlementSnapshot,
} from "./entitlement-window";
import { entitlementIsActive } from "./entitlement-window";

export async function assertActiveEntitlement(userId: string): Promise<void> {
  const admin = createAdminSupabaseClient();
  const { data, error } = await admin
    .from("profiles")
    .select("tier, tier_started_at, tier_expires_at")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;

  if (
    !entitlementIsActive(
      data
        ? {
            tier: data.tier,
            tierStartedAt: data.tier_started_at,
            tierExpiresAt: data.tier_expires_at,
          }
        : null,
    )
  ) {
    throw new ApiError(
      "FORBIDDEN",
      "This feature requires an active subscription.",
    );
  }
}
