import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { ApiError } from "@/lib/api/errors";
import { logger } from "@/lib/logger";
import { createDomainEvent } from "@/lib/events/types";
import { emitDomainEvent } from "@/lib/events/emit";
import { emitProductEvent, productEventIdempotencyKey } from "@/lib/events/product";
import { emitCheckInNotifications } from "@/lib/services/notifications.service";
import { invalidateHomeBundleCache, invalidateLeaderboardRankCache, invalidateSessionSliceCaches } from "@/lib/cache/invalidate";
import { mapCheckInResult, type CheckInDTO } from "@/lib/types/domain.types";

/**
 * Performs the authenticated user's daily check-in.
 *
 * The underlying RPC is idempotent per local day in the user's profile timezone
 * (K-098): a second call the same day is a no-op that returns the current state. Check-in is intentionally NOT
 * gated by usage limits — the streak must never be punished (Streak İstisnası).
 *
 * RPC is service_role-only; the API validates the caller and passes p_user_id.
 *
 * @param requestKey Optional client Idempotency-Key, stored for audit only.
 *                   Daily de-duplication is enforced server-side by date.
 */
export async function performCheckIn(
  userId: string,
  requestKey: string | null,
): Promise<CheckInDTO> {
  const admin = createAdminSupabaseClient();

  const { data, error } = await admin.rpc("perform_daily_check_in", {
    p_request_key: requestKey,
    p_user_id: userId,
  });

  if (error) {
    if (error.code === "P0001") {
      throw new ApiError("CONFLICT", error.message);
    }
    logger.error("[streak.service:checkIn] rpc error", { error: error.message });
    throw new ApiError("INTERNAL_ERROR", "Could not complete the check-in.");
  }
  if (!data) {
    throw new ApiError("INTERNAL_ERROR", "Could not complete the check-in.");
  }

  const dto = mapCheckInResult(data);

  if (!dto.alreadyCheckedIn) {
    void invalidateHomeBundleCache(userId).catch(() => undefined);
    void invalidateLeaderboardRankCache(userId).catch(() => undefined);
    void invalidateSessionSliceCaches(userId).catch(() => undefined);

    emitDomainEvent(
      createDomainEvent("check_in.completed", userId, {
        streak: dto.currentStreak,
      }, userId),
    );
    emitProductEvent({
      name: "activation.action_completed",
      userId,
      properties: { action: "check_in", first: dto.currentStreak === 1 },
      idempotencyKey: productEventIdempotencyKey([
        "activation.action_completed",
        "check_in",
        userId,
        dto.checkedInDate ?? "",
      ]),
    });
    emitProductEvent({
      name: "reactivation.recovery_task_completed",
      userId,
      properties: { task: "check_in" },
      idempotencyKey: productEventIdempotencyKey([
        "reactivation.recovery_task_completed",
        userId,
        dto.checkedInDate ?? "",
      ]),
    });
    // Supabase query builders are lazy: a bare `void builder` never sends the
    // request. Returning it from .then() executes it; failures stay best-effort.
    void Promise.resolve()
      .then(() =>
        (admin as unknown as {
          from: (table: string) => {
            update: (row: Record<string, string>) => {
              eq: (col: string, id: string) => PromiseLike<{ error: { message: string } | null }>;
            };
          };
        })
          .from("profiles")
          .update({ last_meaningful_activity_at: new Date().toISOString() })
          .eq("id", userId),
      )
      .then((res) => {
        if (res?.error) {
          logger.warn("check-in last activity update failed", { error: res.error.message });
        }
      })
      .catch((activityError) => {
        logger.warn("check-in last activity update failed", {
          error: activityError instanceof Error ? activityError.message : "unknown",
        });
      });

    void emitCheckInNotifications(userId, dto).catch((emitError) => {
      logger.warn("check-in notification emit failed", {
        error: emitError instanceof Error ? emitError.message : "unknown",
      });
    });
  }

  return dto;
}
