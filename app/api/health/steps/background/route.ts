import { ApiError } from "@/lib/api/errors";
import { defineRoute } from "@/lib/api/route-handler";
import { enforceUserRateLimit } from "@/lib/api/rate-guard";
import { readHealthSyncBearer } from "@/lib/health/sync-token";
import type { StepSource } from "@/lib/health/step-merge";
import { stepEntriesBodySchema } from "@/lib/health/steps-body";
import { CONSENT_TYPES } from "@/lib/legal/constants";
import {
  resolveHealthSyncToken,
  revokeHealthSyncTokens,
} from "@/lib/repositories/health-sync-token.repository";
import { syncHealthSteps } from "@/lib/services/analytics.service";
import { hasActiveConsentAsService } from "@/lib/services/consent.service";

export const dynamic = "force-dynamic";

const PLATFORM_SOURCE: Record<"ios" | "android", StepSource> = {
  ios: "healthkit",
  android: "health_connect",
};

/**
 * POST /api/health/steps/background — step upload from the phone while the
 * app is closed (HealthKit background delivery, Android WorkManager). The
 * caller proves the user with a device sync token, not a session. The token
 * can write step counts only, and the source is set by its platform.
 */
export const POST = defineRoute(
  { route: "POST /api/health/steps/background", auth: "none", publicRateLimit: "health_sync" },
  async ({ request }) => {
    const token = readHealthSyncBearer(request.headers.get("authorization"));
    if (!token) throw new ApiError("UNAUTHORIZED", "Sign in again to sync steps.");
    const owner = await resolveHealthSyncToken(token);
    if (!owner) throw new ApiError("UNAUTHORIZED", "Sign in again to sync steps.");

    await enforceUserRateLimit(owner.userId, "steps");

    // K-065: withdrawn health consent stops background sync for good.
    if (!(await hasActiveConsentAsService(owner.userId, CONSENT_TYPES.AI_HEALTH))) {
      await revokeHealthSyncTokens(owner.userId);
      throw new ApiError("UNAUTHORIZED", "Health consent is no longer active.");
    }

    const raw = await request.json().catch(() => null);
    const parsed = stepEntriesBodySchema.safeParse(raw);
    if (!parsed.success) {
      throw new ApiError("VALIDATION_ERROR", "Invalid step data.", parsed.error.issues);
    }
    const source = PLATFORM_SOURCE[owner.platform];
    await syncHealthSteps(
      owner.userId,
      parsed.data.entries.map((entry) => ({ ...entry, source })),
    );
    return { synced: parsed.data.entries.length };
  },
);
