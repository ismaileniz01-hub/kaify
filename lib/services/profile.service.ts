import { decryptSafetyField, encryptField } from "@/lib/security/field-crypto";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { ApiError } from "@/lib/api/errors";
import { logger } from "@/lib/logger";
import type { Database } from "@/lib/types/database.types";
import { mapProfileRow, type ProfileDTO } from "@/lib/types/domain.types";
import type { ProfileUpdateInput } from "@/lib/validations/profile.schema";
import { writeProfileWithLegacyMirror } from "@/lib/services/profile-legacy-write";
import {
  createSignedAvatarUrl,
  removeStaleAvatarObjects,
} from "@/lib/services/avatar-storage.service";
import { currentSubscription, hasPaymentIssue, isCanceled } from "@/lib/billing/subscription-state";
import { assertConsent } from "@/lib/services/consent.service";
import { CONSENT_TYPES } from "@/lib/legal/constants";
import { experienceFromHistory } from "@/lib/coaching/training-prescription";
import {
  patchAnalyticsDaily,
  readProfileForRetarget,
  retargetAfterProfileChange,
} from "@/lib/services/analytics.service";

type ProfileUpdateColumns = Database["public"]["Tables"]["profiles"]["Update"];

async function withSignedProfileAvatar(
  dto: ProfileDTO,
  ownerUserId: string,
): Promise<ProfileDTO> {
  const signedAvatar = await createSignedAvatarUrl(dto.avatarUrl, ownerUserId);
  // Never echo a foreign/unsigned storage ref back to the client.
  return { ...dto, avatarUrl: signedAvatar };
}

/**
 * Why the plan is gone. Creem also reports "expired" while it still retries a
 * renewal, and "refunded"/"disputed" are our own marks; only "canceled" is
 * final. Asked only for members whose plan was taken away, so everyone else
 * costs no extra query.
 */
async function readEndedSubscription(
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>,
  userId: string,
): Promise<Pick<ProfileDTO, "subscriptionCanceled" | "paymentIssue">> {
  const { data, error } = await supabase
    .from("creem_subscriptions")
    .select("status, updated_at")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(10);
  if (error) {
    logger.warn("[profile.service] subscription status read failed", { error: error.message });
    return { subscriptionCanceled: false, paymentIssue: false };
  }
  const row = currentSubscription(data ?? []);
  return { subscriptionCanceled: isCanceled(row), paymentIssue: hasPaymentIssue(row) };
}

/**
 * Fetches the authenticated user's own profile.
 * RLS restricts the row to the caller; the explicit id filter is defense-in-depth.
 */
export async function getOwnProfile(
  userId: string,
  options?: { signAvatar?: boolean; includeHealthNotes?: boolean },
): Promise<ProfileDTO> {
  const supabase = await createServerSupabaseClient();

  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .single();

  if (error || !data) {
    throw new ApiError("NOT_FOUND", "Profile not found.");
  }

  // Health notes go only to the screen that edits them, not into the
  // session payload every page loads.
  const dto = options?.includeHealthNotes
    ? withHealthNotes(mapProfileRow(data), data)
    : mapProfileRow(data);
  if (!dto.tier && dto.tierStartedAt) {
    Object.assign(dto, await readEndedSubscription(supabase, userId));
  }
  if (options?.signAvatar === false) {
    const avatar = dto.avatarUrl;
    if (avatar && !avatar.startsWith("http") && !avatar.startsWith("/")) {
      return { ...dto, avatarUrl: null };
    }
    return dto;
  }
  return withSignedProfileAvatar(dto, userId);
}

/** Own-profile health notes, decrypted for the edit screen. */
function withHealthNotes(
  dto: ProfileDTO,
  row: {
    allergies?: string | null;
    health_conditions?: string | null;
    disliked_foods?: string | null;
    training_history?: string | null;
    activity_level?: string | null;
    training_days_per_week?: number | null;
    dietary_preference?: string | null;
  },
): ProfileDTO {
  return {
    ...dto,
    trainingSetup: {
      trainingHistory: row.training_history ?? null,
      activityLevel: row.activity_level ?? null,
      trainingDaysPerWeek: row.training_days_per_week ?? null,
      dietaryPreference: row.dietary_preference ?? null,
    },
    healthNotes: {
      allergies: decryptSafetyField(row.allergies, "profiles.allergies") ?? "",
      healthConditions:
        decryptSafetyField(row.health_conditions, "profiles.health_conditions") ?? "",
      dislikedFoods: row.disliked_foods ?? "",
    },
  };
}

const TIMEZONE_CHANGE_COOLDOWN_MS = 24 * 60 * 60 * 1000;

/**
 * Updates the authenticated user's own profile with validated, non-sensitive
 * fields. Protected columns are excluded at the schema level and enforced again
 * by the database trigger.
 */
export async function updateOwnProfile(
  userId: string,
  patch: ProfileUpdateInput,
): Promise<ProfileDTO> {
  // K-065: body measurements are health data; store them only after consent.
  if (
    patch.heightCm !== undefined ||
    patch.weightKg !== undefined ||
    patch.allergies !== undefined ||
    patch.healthConditions !== undefined
  ) {
    await assertConsent(userId, CONSENT_TYPES.AI_HEALTH);
  }
  const supabase = await createServerSupabaseClient();
  let timezonePatch: { timezone: string; timezone_updated_at: string } | null =
    null;

  if (patch.timezone !== undefined) {
    const { data: current, error: readError } = await supabase
      .from("profiles")
      .select("timezone, timezone_updated_at, created_at")
      .eq("id", userId)
      .maybeSingle();

    if (readError) {
      logger.error("[profile.service:update] timezone read error", {
        error: readError.message,
      });
      throw new ApiError("INTERNAL_ERROR", "Could not update the profile.");
    }

    const prevTz = current?.timezone ?? "UTC";
    if (patch.timezone !== prevTz) {
      const updatedAt = current?.timezone_updated_at
        ? new Date(current.timezone_updated_at).getTime()
        : 0;
      // K-007: the first move off the 'UTC' column default is the device's
      // real zone, not a change; timezone_updated_at defaults to signup time,
      // so the cooldown would otherwise block it for the whole first day.
      // Only while the zone was never set: otherwise X -> UTC -> Y would make
      // UTC a free stop and allow two changes per day.
      const createdAt = current?.created_at
        ? new Date(current.created_at).getTime()
        : 0;
      const neverSet = createdAt > 0 && updatedAt - createdAt < 5 * 60 * 1000;
      const firstRealZone = prevTz === "UTC" && neverSet;
      if (
        !firstRealZone &&
        updatedAt > 0 &&
        Date.now() - updatedAt < TIMEZONE_CHANGE_COOLDOWN_MS
      ) {
        throw new ApiError(
          "CONFLICT",
          "The time zone can be changed once every 24 hours.",
        );
      }
      timezonePatch = {
        timezone: patch.timezone,
        timezone_updated_at: new Date().toISOString(),
      };
    }
  }

  const updates: ProfileUpdateColumns = {};

  if (patch.displayName !== undefined) updates.display_name = patch.displayName;
  // Only allow clearing; uploads go through POST /api/profile/avatar.
  if (patch.avatarUrl === null) updates.avatar_url = null;
  if (patch.gender !== undefined) updates.gender = patch.gender;
  if (patch.heightCm !== undefined) updates.height_cm = patch.heightCm;
  if (patch.weightKg !== undefined) updates.weight_kg = patch.weightKg;
  if (patch.experienceLevel !== undefined) {
    updates.experience_level = patch.experienceLevel;
  }
  if (patch.trainingHistory !== undefined) {
    updates.training_history = patch.trainingHistory;
    // The level coaches and targets read always follows training age.
    updates.experience_level = experienceFromHistory(patch.trainingHistory);
  }
  if (patch.activityLevel !== undefined) updates.activity_level = patch.activityLevel;
  if (patch.trainingDaysPerWeek !== undefined) {
    updates.training_days_per_week = patch.trainingDaysPerWeek;
  }
  if (patch.dietaryPreference !== undefined) {
    updates.dietary_preference = patch.dietaryPreference;
  }
  if (patch.equipmentAccess !== undefined) {
    updates.equipment_access = patch.equipmentAccess;
  }
  if (patch.isNatural !== undefined) updates.is_natural = patch.isNatural;
  if (patch.bio !== undefined) updates.bio = patch.bio === "" ? null : patch.bio;
  if (patch.countryCode !== undefined) updates.country_code = patch.countryCode;
  if (patch.cityName !== undefined) updates.city_name = patch.cityName === "" ? null : patch.cityName;
  if (patch.locale !== undefined) updates.locale = patch.locale;
  // Allergies and health conditions are health data: stored encrypted.
  if (patch.allergies !== undefined) {
    updates.allergies = patch.allergies
      ? encryptField(patch.allergies, "profiles.allergies")
      : null;
  }
  if (patch.healthConditions !== undefined) {
    updates.health_conditions = patch.healthConditions
      ? encryptField(patch.healthConditions, "profiles.health_conditions")
      : null;
  }
  if (patch.dislikedFoods !== undefined) {
    updates.disliked_foods = patch.dislikedFoods || null;
  }

  if (timezonePatch) {
    const admin = createAdminSupabaseClient();
    const { error: tzError } = await admin
      .from("profiles")
      .update(timezonePatch)
      .eq("id", userId);
    if (tzError) {
      logger.error("[profile.service:update] timezone write error", {
        error: tzError.message,
      });
      throw new ApiError("INTERNAL_ERROR", "Could not update the profile.");
    }
  }

  if (Object.keys(updates).length === 0) {
    return getOwnProfile(userId, { includeHealthNotes: true });
  }

  // Answers the calorie and macro targets are built from: when one changes,
  // the automatic targets follow (a calorie goal the user typed is kept).
  const affectsTargets =
    updates.weight_kg !== undefined ||
    updates.height_cm !== undefined ||
    updates.gender !== undefined ||
    updates.activity_level !== undefined ||
    updates.training_days_per_week !== undefined ||
    updates.experience_level !== undefined;
  const before = affectsTargets ? await readProfileForRetarget(userId) : null;

  // K-011: legacy mirror columns (full_name, height, weight, experience) are
  // written only where they exist; the canonical update always happens.
  const { data, error } = await writeProfileWithLegacyMirror(
    updates as Record<string, unknown>,
    (payload) =>
      supabase
        .from("profiles")
        .update(payload as ProfileUpdateColumns)
        .eq("id", userId)
        .select("*")
        .single(),
  );

  if (error || !data) {
    logger.error("[profile.service:update] error", {
      error: error?.message ?? "no row returned",
    });
    throw new ApiError("INTERNAL_ERROR", "Could not update the profile.");
  }

  // K-093: a removed avatar is deleted from storage, not only unlinked.
  if (patch.avatarUrl === null) await removeStaleAvatarObjects(userId, null);

  if (affectsTargets) {
    const retarget = await retargetAfterProfileChange(userId, before);
    // Workouts target is the planned training days per week.
    if (updates.training_days_per_week !== undefined) {
      try {
        await patchAnalyticsDaily(userId, {
          workoutsTarget: Math.max(1, Number(updates.training_days_per_week)),
        });
      } catch {
        // Best effort: the profile itself is saved.
      }
    }
    if (retarget) {
      return withSignedProfileAvatar(
        { ...withHealthNotes(mapProfileRow(data), data), targetsUpdated: true },
        userId,
      );
    }
  }

  return withSignedProfileAvatar(withHealthNotes(mapProfileRow(data), data), userId);
}
