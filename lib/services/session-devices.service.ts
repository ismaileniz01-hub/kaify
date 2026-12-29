import { createServerSupabaseClient } from "@/lib/supabase/server";
import { ApiError } from "@/lib/api/errors";
import { logger } from "@/lib/logger";
import { describeDevice, type DeviceKind } from "@/lib/auth/device-label";

export type SessionDeviceDTO = {
  id: string;
  /** "iPhone", "Windows · Chrome"; null when the device did not say. */
  label: string | null;
  kind: DeviceKind;
  current: boolean;
  lastSeenAt: string;
};

export type SessionDevicesDTO = {
  /** False until migration 20261228150000 is in this database. */
  available: boolean;
  devices: SessionDeviceDTO[];
};

const FUNCTION_MISSING = "PGRST202";

/** The devices signed in to the caller's own account. */
export async function listSessionDevices(): Promise<SessionDevicesDTO> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("list_my_sessions");
  if (error) {
    if (error.code === FUNCTION_MISSING) return { available: false, devices: [] };
    logger.error("[session-devices] list failed", { error: error.message });
    throw new ApiError("INTERNAL_ERROR", "Could not load the devices.");
  }
  return {
    available: true,
    devices: (data ?? []).map((row) => ({
      id: row.id,
      ...describeDevice(row.user_agent),
      current: row.is_current,
      lastSeenAt: row.last_seen_at,
    })),
  };
}

/** Signs one other device out. The device in use is left alone by the database. */
export async function revokeSessionDevice(sessionId: string): Promise<{ revoked: boolean }> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("revoke_my_session", { p_session_id: sessionId });
  if (error) {
    logger.error("[session-devices] revoke failed", { error: error.message });
    throw new ApiError("INTERNAL_ERROR", "Could not sign the device out.");
  }
  return { revoked: Boolean(data) };
}
