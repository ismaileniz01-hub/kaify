import * as Sentry from "@sentry/nextjs";
import { ApiError } from "@/lib/api/errors";
import { defineRoute } from "@/lib/api/route-handler";
import { logger } from "@/lib/logger";
import {
  NATIVE_CRASH_MAX_BODY_BYTES,
  nativeCrashFingerprint,
  nativeCrashSchema,
} from "@/lib/observability/native-crash";
import { parseJsonWithLimit } from "@/lib/security/body-limit";

export const runtime = "nodejs";

/** POST /api/rum/native-crash — a crash the iPhone app reports on its next launch. */
export const POST = defineRoute(
  {
    route: "POST /api/rum/native-crash",
    auth: "none",
    publicRateLimit: "client_beacon",
    requireCsrf: false,
  },
  async ({ request }) => {
    const raw = await parseJsonWithLimit(request, NATIVE_CRASH_MAX_BODY_BYTES).catch(() => null);
    const parsed = nativeCrashSchema.safeParse(raw);
    if (!parsed.success) {
      throw new ApiError("VALIDATION_ERROR", "Invalid report.");
    }
    const { frames, ...facts } = parsed.data;
    logger.warn("native.crash", { ...facts, top: frames[0] ?? "" });
    Sentry.captureMessage(`iOS ${facts.kind}: ${facts.terminationReason ?? frames[0] ?? "unknown"}`, {
      level: facts.kind === "crash" ? "fatal" : "warning",
      fingerprint: nativeCrashFingerprint(parsed.data),
      tags: { platform: "ios", app_version: facts.appVersion, os_version: facts.osVersion },
      extra: { ...facts, frames },
    });
    return { accepted: true as const };
  },
);
