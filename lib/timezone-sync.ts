import { isValidTimezone } from "@/lib/validations/profile.schema";

/** The device's IANA timezone, or null when the runtime cannot tell. */
export function deviceTimezone(): string | null {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz && isValidTimezone(tz) ? tz : null;
  } catch {
    return null;
  }
}

/**
 * K-007: the zone to save on the profile, or null when nothing needs saving.
 * The profile column defaults to 'UTC' and nothing else ever wrote it, so
 * every user's day, streak and reminders ran on UTC.
 */
export function timezoneToSync(
  profileTimezone: string | null | undefined,
  device: string | null,
): string | null {
  if (!device) return null;
  return device === (profileTimezone || "UTC") ? null : device;
}
