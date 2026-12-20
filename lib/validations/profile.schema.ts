import { z } from "zod";
import {
  ACTIVITY_LEVELS,
  DIETARY_PREFERENCES,
  EQUIPMENT_ACCESS_OPTIONS,
  EXPERIENCE_LEVELS,
  GENDERS,
  TRAINING_HISTORY,
  localeSchema,
} from "@/lib/validations/onboarding.schema";

/** True when `tz` is a valid IANA timezone the runtime recognizes. */
export function isValidTimezone(tz: string): boolean {
  if (!tz || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/**
 * PATCH /api/profile body schema.
 *
 * SECURITY: `.strict()` rejects any unknown keys, so protected columns such as
 * `tier`, `onboarding_status`, `referral_code`, and `team_chat_unlocked` can
 * never be submitted from the client. The SQL `protect_profile_columns` trigger
 * is the database-level backstop for the same guarantee.
 */
export const profileUpdateSchema = z
  .object({
    displayName: z.string().trim().min(1, "Name is required").max(80, "Name too long"),
    /**
     * Avatars are uploaded only via POST /api/profile/avatar (owned storage path).
     * PATCH may clear the avatar with `null` — arbitrary URLs are rejected (IDOR hardening).
     */
    avatarUrl: z.null(),
    gender: z.enum(GENDERS),
    heightCm: z.number().int().min(50).max(280),
    weightKg: z.number().min(20).max(500),
    experienceLevel: z.enum(EXPERIENCE_LEVELS),
    // Sign-up answers that used to be fixed forever after sign-up.
    trainingHistory: z.enum(TRAINING_HISTORY),
    activityLevel: z.enum(ACTIVITY_LEVELS),
    trainingDaysPerWeek: z.number().int().min(0).max(7),
    dietaryPreference: z.enum(DIETARY_PREFERENCES),
    equipmentAccess: z.enum(EQUIPMENT_ACCESS_OPTIONS),
    isNatural: z.boolean(),
    bio: z.string().trim().max(1000, "Bio too long"),
    // Same limits as onboarding. Empty clears the note.
    allergies: z.string().trim().max(500, "Too long"),
    healthConditions: z.string().trim().max(500, "Too long"),
    dislikedFoods: z.string().trim().max(500, "Too long"),
    countryCode: z
      .string()
      .trim()
      .length(2, "Country code must be 2 letters")
      .regex(/^[A-Za-z]{2}$/, "Invalid country code")
      .transform((value) => value.toUpperCase()),
    cityName: z.string().trim().min(1).max(100),
    locale: localeSchema,
    timezone: z
      .string()
      .trim()
      .max(64)
      .refine(isValidTimezone, "Invalid IANA timezone"),
  })
  .partial()
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    "At least one field must be provided",
  );

export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;
