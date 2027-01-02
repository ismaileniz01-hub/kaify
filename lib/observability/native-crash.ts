import { z } from "zod";

/**
 * Crash reports from the iPhone app (ios/App/App/CrashReporter.swift). Apple's
 * MetricKit hands the app its own crash on the next launch; the app posts it
 * here and it becomes a Sentry event. No user id or token is sent.
 */
export const NATIVE_CRASH_MAX_BODY_BYTES = 64 * 1024;

const label = z.string().max(200).optional();

export const nativeCrashSchema = z.object({
  platform: z.literal("ios"),
  kind: z.enum(["crash", "hang"]),
  appVersion: z.string().max(40),
  buildVersion: z.string().max(40),
  osVersion: z.string().max(80),
  deviceType: z.string().max(80),
  exceptionType: z.number().int().optional(),
  signal: z.number().int().optional(),
  terminationReason: label,
  /** "binary+offset" lines, the crashed thread first. */
  frames: z.array(z.string().max(200)).max(200),
});

export type NativeCrash = z.infer<typeof nativeCrashSchema>;

/** Same place in the code = same issue, whatever the build. */
export function nativeCrashFingerprint(crash: NativeCrash): string[] {
  return ["ios-native", crash.kind, String(crash.signal ?? crash.exceptionType ?? ""), ...crash.frames.slice(0, 3)];
}
