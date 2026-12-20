import { createServerSupabaseClient } from "@/lib/supabase/server";
import { ApiError } from "@/lib/api/errors";
import { logger } from "@/lib/logger";
import { encryptField } from "@/lib/security/field-crypto";
import { hasPaidPlan } from "@/lib/auth/post-auth-redirect";
import { mapProfileRow, type ProfileDTO } from "@/lib/types/domain.types";
import type { OnboardingInput } from "@/lib/validations/onboarding.schema";
import type { SignupBasicsInput } from "@/lib/validations/signup-basics.schema";
import { recommendOnboardingNutrition } from "@/lib/nutrition/onboarding-recommendation";
import { experienceFromHistory } from "@/lib/coaching/training-prescription";
import { patchAnalyticsDaily } from "@/lib/services/analytics.service";
import { emitProductEvent, productEventIdempotencyKey } from "@/lib/events/product";

/**
 * Maps a Postgres RPC error (raised via RAISE ... USING ERRCODE) to an ApiError.
 *  - P0001 -> business-rule conflict (409)
 *  - P0002 -> profile not found (404)
 *  - anything else -> masked 500
 */
function mapRpcError(
  context: string,
  error: { code?: string; message: string },
): ApiError {
  if (error.code === "P0001") {
    return new ApiError("CONFLICT", error.message);
  }
  if (error.code === "P0002") {
    return new ApiError("NOT_FOUND", "Profile not found.");
  }
  logger.error(`[${context}] rpc error`, { error: error.message });
  return new ApiError("INTERNAL_ERROR", "Could not complete the operation.");
}

/**
 * Completes onboarding for the authenticated user.
 * Transitions onboarding_status PAID -> FORMS_COMPLETED via SECURITY DEFINER RPC.
 */
export async function completeOnboarding(
  rawInput: OnboardingInput,
): Promise<ProfileDTO> {
  const supabase = await createServerSupabaseClient();
  // "How long have you trained" is the question now; the coarse level the
  // rest of the app reads is derived from it, never self-rated.
  const input: OnboardingInput = rawInput.trainingHistory
    ? { ...rawInput, experienceLevel: experienceFromHistory(rawInput.trainingHistory) }
    : rawInput;
  const recommendation = recommendOnboardingNutrition(input, new Date());

  const legacyArgs = {
    p_display_name: input.displayName,
    p_gender: input.gender,
    p_height_cm: input.heightCm,
    p_weight_kg: input.weightKg,
    p_experience_level: input.experienceLevel,
    p_is_natural: input.isNatural,
    p_bio: input.bio,
    p_locale: input.locale,
    p_birth_date: input.birthDate,
    p_primary_goal: input.primaryGoal,
    p_activity_level: input.activityLevel,
    p_training_days_per_week: input.trainingDaysPerWeek,
    p_dietary_preference: input.dietaryPreference,
    p_allergies: encryptField(input.allergies, "profiles.allergies"),
    p_disliked_foods: input.dislikedFoods,
    p_health_conditions: encryptField(input.healthConditions, "profiles.health_conditions"),
    p_country_code: input.countryCode,
  };
  const persistedTargetArgs = {
    ...legacyArgs,
    p_equipment_access: input.equipmentAccess,
    p_calorie_goal: recommendation.calorieTarget,
    p_workouts_target: recommendation.workoutsTarget,
  };
  let { data, error } = await supabase.rpc("complete_onboarding", {
    ...persistedTargetArgs,
    p_maintenance_calorie_goal: recommendation.maintenanceCalories,
  });

  // Rolling deploy stage one: maintenance migration is not visible yet, but
  // the calorie/equipment persistence migration is.
  if (
    error &&
    (error.code === "PGRST202" ||
      /p_maintenance_calorie_goal|schema cache/i.test(error.message))
  ) {
    logger.warn(
      "[onboarding.service:complete] using pre-maintenance RPC signature",
    );
    const previous = await supabase.rpc(
      "complete_onboarding",
      persistedTargetArgs,
    );
    data = previous.data;
    error = previous.error;
  }

  // Rolling deploy stage two: neither persistence migration is visible yet.
  if (
    error &&
    (error.code === "PGRST202" ||
      /p_equipment_access|p_calorie_goal|p_workouts_target|schema cache/i.test(
        error.message,
      ))
  ) {
    logger.warn(
      "[onboarding.service:complete] using pre-persistence RPC signature",
    );
    const oldest = await supabase.rpc("complete_onboarding", legacyArgs);
    data = oldest.data;
    error = oldest.error;
  }

  if (error) {
    throw mapRpcError("onboarding.service:complete", error);
  }
  if (!data) {
    throw new ApiError("INTERNAL_ERROR", "Could not complete onboarding.");
  }

  const profile = mapProfileRow(data);

  if (input.trainingHistory) {
    // Its own write so sign-up never fails on it (the column is additive).
    const { error: historyError } = await supabase
      .from("profiles")
      .update({ training_history: input.trainingHistory })
      .eq("id", profile.id);
    if (historyError) {
      logger.warn("[onboarding.service:complete] training history not saved", {
        error: historyError.message,
      });
    }
  }

  // K-031: personal goals instead of the 2100 kcal / 150/250/65 g / 2.5 L
  // table defaults for everyone. Later days carry them forward (K-006).
  // Written to the user's own "today" and to the UTC "today" the RPC used:
  // they differ near midnight, and calories used to land on one day and the
  // macros on the other (the next day then started from table defaults).
  // An existing row also kept its default 2100 kcal; the explicit patch wins.
  // Best effort: onboarding already succeeded.
  const targets = {
    calorieGoal: recommendation.calorieTarget,
    proteinGoalG: recommendation.proteinGoalG,
    carbsGoalG: recommendation.carbsGoalG,
    fatGoalG: recommendation.fatGoalG,
    workoutsTarget: recommendation.workoutsTarget,
    waterGoalLiters: recommendation.waterGoalLiters,
  };
  try {
    await patchAnalyticsDaily(profile.id, targets);
    const utcToday = new Date().toISOString().slice(0, 10);
    await patchAnalyticsDaily(profile.id, targets, utcToday);
  } catch (macroError) {
    logger.warn("[onboarding.service:complete] daily goals not saved", {
      error: macroError instanceof Error ? macroError.message : "unknown",
    });
  }

  emitProductEvent({
    name: "onboarding.completed",
    userId: profile.id,
    platform: "web",
    properties: {
      flow: "full",
      version: "v2",
      goal: input.primaryGoal,
      training_history: input.trainingHistory ?? input.experienceLevel,
    },
    idempotencyKey: productEventIdempotencyKey(["onboarding.completed", profile.id]),
  });

  // Paid users who finish forms after checkout would otherwise stay
  // FORMS_COMPLETED forever (apply_subscription only promotes when already
  // past PAID). Never treat a default/unpaid tier as a real plan.
  if (hasPaidPlan(profile)) {
    return (await tryActivateUser(profile)) ?? profile;
  }

  return profile;
}

export async function saveSignupBasics(
  input: SignupBasicsInput,
): Promise<ProfileDTO> {
  const supabase = await createServerSupabaseClient();
  const { data: sessionData } = await supabase.auth.getUser();
  const userId = sessionData.user?.id;
  if (!userId) {
    throw new ApiError("UNAUTHORIZED", "A session is required.");
  }

  const { data, error } = await supabase
    .from("profiles")
    .update({
      display_name: input.displayName,
      birth_date: input.birthDate,
      country_code: input.countryCode,
      locale: input.locale,
    })
    .eq("id", userId)
    .select("*")
    .single();

  if (error || !data) {
    logger.error("[onboarding.service:basics] error", {
      error: error?.message ?? "no row",
    });
    throw new ApiError("INTERNAL_ERROR", "Could not save the profile.");
  }

  emitProductEvent({
    name: "signup.completed",
    userId,
    platform: "web",
    properties: { flow: "progressive", method: "otp" },
    idempotencyKey: productEventIdempotencyKey(["signup.completed", userId]),
  });

  return mapProfileRow(data);
}

/**
 * Activates the authenticated user.
 * Transitions onboarding_status FORMS_COMPLETED -> ACTIVE (idempotent).
 * Wired from first check-in and post-forms (when already subscribed).
 */
export async function activateUser(): Promise<ProfileDTO> {
  const supabase = await createServerSupabaseClient();

  const { data, error } = await supabase.rpc("activate_user", {});

  if (error) {
    throw mapRpcError("onboarding.service:activate", error);
  }
  if (!data) {
    throw new ApiError("INTERNAL_ERROR", "Could not activate the user.");
  }

  return mapProfileRow(data);
}

/**
 * Best-effort activation — never fails the caller (check-in / onboarding).
 * Returns the activated profile when successful, otherwise `fallback`.
 */
export async function tryActivateUser(
  fallback?: ProfileDTO,
): Promise<ProfileDTO | undefined> {
  try {
    return await activateUser();
  } catch (error) {
    if (error instanceof ApiError && error.code === "CONFLICT") {
      return fallback;
    }
    logger.warn("[onboarding.service:tryActivate] skipped", {
      error: error instanceof Error ? error.message : "unknown",
    });
    return fallback;
  }
}
