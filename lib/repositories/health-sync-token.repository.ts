import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { ApiError } from "@/lib/api/errors";
import { logger } from "@/lib/logger";
import {
  createHealthSyncToken,
  hashHealthSyncToken,
  healthSyncHashesEqual,
} from "@/lib/health/sync-token";

export type HealthSyncPlatform = "ios" | "android";

/** health_sync_tokens has no RLS policies: only the service role reads or writes it. */
function serviceClient() {
  return createAdminSupabaseClient();
}

/** New token for this device; the user's older token on the same platform stops working. */
export async function issueHealthSyncToken(
  userId: string,
  platform: HealthSyncPlatform,
): Promise<string> {
  const admin = serviceClient();
  const now = new Date().toISOString();
  const { error: revokeError } = await admin
    .from("health_sync_tokens")
    .update({ revoked_at: now })
    .eq("user_id", userId)
    .eq("platform", platform)
    .is("revoked_at", null);
  if (revokeError) {
    logger.error("[health-sync-token] revoke before issue failed", { error: revokeError.message });
    throw new ApiError("INTERNAL_ERROR", "Could not set up background step sync.");
  }

  const token = createHealthSyncToken();
  const { error } = await admin.from("health_sync_tokens").insert({
    user_id: userId,
    platform,
    token_hash: hashHealthSyncToken(token),
  });
  if (error) {
    logger.error("[health-sync-token] insert failed", { error: error.message });
    throw new ApiError("INTERNAL_ERROR", "Could not set up background step sync.");
  }
  return token;
}

export async function revokeHealthSyncTokens(userId: string): Promise<void> {
  const admin = serviceClient();
  const { error } = await admin
    .from("health_sync_tokens")
    .update({ revoked_at: new Date().toISOString() })
    .eq("user_id", userId)
    .is("revoked_at", null);
  if (error) {
    logger.error("[health-sync-token] revoke failed", { error: error.message });
    throw new ApiError("INTERNAL_ERROR", "Could not turn off background step sync.");
  }
}

export type ResolvedHealthSyncToken = {
  id: string;
  userId: string;
  platform: HealthSyncPlatform;
};

/** Live token → its owner, or null. Records when it was last used. */
export async function resolveHealthSyncToken(
  token: string,
): Promise<ResolvedHealthSyncToken | null> {
  const admin = serviceClient();
  const tokenHash = hashHealthSyncToken(token);
  const { data, error } = await admin
    .from("health_sync_tokens")
    .select("id, user_id, platform, token_hash, revoked_at")
    .eq("token_hash", tokenHash)
    .maybeSingle();
  if (error) {
    logger.error("[health-sync-token] lookup failed", { error: error.message });
    throw new ApiError("SERVICE_UNAVAILABLE", "Try again later.");
  }
  const row = data as
    | { id: string; user_id: string; platform: string; token_hash: string; revoked_at: string | null }
    | null;
  if (!row || row.revoked_at || !healthSyncHashesEqual(row.token_hash, tokenHash)) return null;
  if (row.platform !== "ios" && row.platform !== "android") return null;

  const { error: touchError } = await admin
    .from("health_sync_tokens")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", row.id);
  if (touchError) {
    logger.warn("[health-sync-token] last_used_at update failed", { error: touchError.message });
  }

  return { id: row.id, userId: row.user_id, platform: row.platform };
}
