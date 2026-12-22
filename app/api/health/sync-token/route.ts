import { z } from "zod";
import { ApiError } from "@/lib/api/errors";
import { defineRoute } from "@/lib/api/route-handler";
import {
  issueHealthSyncToken,
  revokeHealthSyncTokens,
} from "@/lib/repositories/health-sync-token.repository";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ platform: z.enum(["ios", "android"]) });

/**
 * POST /api/health/sync-token — a device credential that only uploads step
 * counts, for background sync while the app is closed. Needs health consent.
 */
export const POST = defineRoute(
  { route: "POST /api/health/sync-token", rateLimit: "steps", requireAiConsent: true },
  async ({ user, request }) => {
    const raw = await request.json().catch(() => null);
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
      throw new ApiError("VALIDATION_ERROR", "Invalid platform.", parsed.error.issues);
    }
    const token = await issueHealthSyncToken(user.id, parsed.data.platform);
    return { token };
  },
);

/** DELETE /api/health/sync-token — stops background sync on every device. */
export const DELETE = defineRoute(
  { route: "DELETE /api/health/sync-token", rateLimit: "steps" },
  async ({ user }) => {
    await revokeHealthSyncTokens(user.id);
    return { revoked: true };
  },
);
