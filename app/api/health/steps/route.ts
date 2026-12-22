import { ApiError } from "@/lib/api/errors";
import { defineRoute } from "@/lib/api/route-handler";
import { stepEntriesBodySchema } from "@/lib/health/steps-body";
import { syncHealthSteps } from "@/lib/services/analytics.service";

export const dynamic = "force-dynamic";

/** POST /api/health/steps — Apple Health / Health Connect step sync from the open app. */
export const POST = defineRoute(
  // K-065: step counts are health data; store them only after health consent.
  { route: "POST /api/health/steps", rateLimit: "steps", requireAiConsent: true },
  async ({ user, request }) => {
    const raw = await request.json().catch(() => null);
    const parsed = stepEntriesBodySchema.safeParse(raw);
    if (!parsed.success) {
      throw new ApiError("VALIDATION_ERROR", "Invalid step data.", parsed.error.issues);
    }
    await syncHealthSteps(user.id, parsed.data.entries);
    return { synced: parsed.data.entries.length };
  },
);
