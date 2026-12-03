import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { logger } from "@/lib/logger";
import { sanitizeAvatarStorageRef } from "@/lib/services/avatar-storage.service";
import { verifyAvatarViewToken } from "@/lib/security/avatar-access-token";

const BUCKET = "avatars";

/**
 * Bytes of the avatar the profile CURRENTLY points at. A removed or replaced
 * avatar stays in storage, so listing the user's folder would keep serving
 * it (K-093): the profile's avatar_url decides, and none means no avatar.
 */
export async function loadAvatarBytesForToken(
  token: string,
): Promise<{ body: ArrayBuffer; contentType: string } | null> {
  const userId = verifyAvatarViewToken(token);
  if (!userId) return null;

  const admin = createAdminSupabaseClient();
  const { data: profile, error } = await admin
    .from("profiles")
    .select("avatar_url")
    .eq("id", userId)
    .maybeSingle();
  if (error || !profile) return null;

  const path = sanitizeAvatarStorageRef(profile.avatar_url ?? null, userId);
  if (!path) return null;

  const { data, error: dlError } = await admin.storage.from(BUCKET).download(path);
  if (dlError || !data) {
    logger.warn("[avatar-media] download failed", { error: dlError?.message });
    return null;
  }

  const contentType = data.type || "image/jpeg";
  const body = await data.arrayBuffer();
  return { body, contentType };
}
