import { defineRoute } from "@/lib/api/route-handler";
import { getOptionalIdempotencyKey } from "@/lib/api/idempotency";
import { withIdempotency } from "@/lib/api/idempotency-store";
import {
  MAX_JSON_BODY_CHAT,
  parseJsonWithLimit,
} from "@/lib/security/body-limit";
import { ApiError } from "@/lib/api/errors";
import {
  confirmPendingAnalytics,
  correctPendingAnalytics,
  rejectPendingAnalytics,
} from "@/lib/services/analytics-confirmation.service";
import { parseConfirmationEdit } from "@/lib/analytics/confirmation-edit";

export const dynamic = "force-dynamic";

export const POST = defineRoute(
  // K-065: confirmed meals are health data; store them only after health consent.
  { route: "POST /api/analytics/confirm", auth: "user", requireAiConsent: true },
  async ({ user, request }) => {
    const raw = (await parseJsonWithLimit(request, MAX_JSON_BODY_CHAT)) as Record<
      string,
      unknown
    > | null;
    const pendingId = typeof raw?.pendingId === "string" ? raw.pendingId : "";
    const action =
      raw?.action === "reject" || raw?.action === "correct" ? raw.action : "confirm";

    if (!pendingId) {
      throw new ApiError("VALIDATION_ERROR", "pendingId is required.");
    }
    const edit = action === "correct" ? parseConfirmationEdit(raw) : null;

    const key = getOptionalIdempotencyKey(request);
    return withIdempotency({
      userId: user.id,
      endpoint: "POST /api/analytics/confirm",
      key,
      requestBody: { pendingId, action, edit },
      handler: async () => {
        if (action === "reject") {
          await rejectPendingAnalytics(user.id, pendingId);
        } else if (edit) {
          await correctPendingAnalytics(user.id, pendingId, edit);
        } else {
          await confirmPendingAnalytics(user.id, pendingId);
        }
        return { ok: true, action };
      },
    });
  },
);
