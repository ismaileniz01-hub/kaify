import { defineRoute } from "@/lib/api/route-handler";
import { getOptionalIdempotencyKey } from "@/lib/api/idempotency";
import { withIdempotency } from "@/lib/api/idempotency-store";
import {
  MAX_JSON_BODY_CHAT,
  parseJsonWithLimit,
} from "@/lib/security/body-limit";
import { ApiError } from "@/lib/api/errors";
import { describeDevice } from "@/lib/auth/device-label";
import { isSupportTopic } from "@/lib/support/subject";
import {
  getUserSupportTicket,
  sendUserSupportMessage,
} from "@/lib/services/support.service";

export const dynamic = "force-dynamic";

/** One support message, not a document (K-090). */
const MAX_SUPPORT_MESSAGE_CHARS = 4000;

export const GET = defineRoute(
  { route: "GET /api/support", auth: "user" },
  async ({ user }) => getUserSupportTicket(user.id),
);

export const POST = defineRoute(
  { route: "POST /api/support", auth: "user", rateLimit: "support_message" },
  async ({ user, request }) => {
    const raw = (await parseJsonWithLimit(request, MAX_JSON_BODY_CHAT)) as {
      message?: string;
      topic?: unknown;
      appVersion?: unknown;
    } | null;
    const message = typeof raw?.message === "string" ? raw.message : "";
    if (!message.trim()) {
      throw new ApiError("VALIDATION_ERROR", "The message cannot be empty.");
    }
    if (message.length > MAX_SUPPORT_MESSAGE_CHARS) {
      throw new ApiError("VALIDATION_ERROR", "The message is too long.");
    }
    const appVersion =
      typeof raw?.appVersion === "string" && /^[\w.() -]{1,24}$/.test(raw.appVersion) ? raw.appVersion : null;
    const device = describeDevice(request.headers.get("user-agent")).label;
    const context = {
      topic: isSupportTopic(raw?.topic) ? raw.topic : undefined,
      client: [device, appVersion].filter(Boolean).join(" · ") || null,
    };
    return withIdempotency({
      userId: user.id,
      endpoint: "POST /api/support",
      key: getOptionalIdempotencyKey(request),
      requestBody: { message, topic: context.topic },
      handler: () => sendUserSupportMessage(user.id, message, context),
    });
  },
);
