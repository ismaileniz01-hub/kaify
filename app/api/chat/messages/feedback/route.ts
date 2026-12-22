import { ApiError } from "@/lib/api/errors";
import { defineRoute } from "@/lib/api/route-handler";
import { FEEDBACK_REASONS } from "@/lib/chat/feedback";
import { parseJsonWithLimit } from "@/lib/security/body-limit";
import { rateCoachMessage } from "@/lib/services/chat-feedback.service";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z
  .object({
    messageId: z.string().uuid(),
    rating: z.union([z.literal(1), z.literal(-1)]),
    reason: z.enum(FEEDBACK_REASONS).optional(),
  })
  .strict();

/** POST /api/chat/messages/feedback — thumbs up or down on a coach reply. */
export const POST = defineRoute(
  { route: "POST /api/chat/messages/feedback" },
  async ({ request }) => {
    const parsed = bodySchema.safeParse(await parseJsonWithLimit(request, 2 * 1024));
    if (!parsed.success) {
      throw new ApiError("VALIDATION_ERROR", "Invalid rating.", parsed.error.issues);
    }
    return rateCoachMessage(parsed.data);
  },
);
