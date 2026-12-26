import { withIdempotency } from "@/lib/api/idempotency-store";
import { defineRoute } from "@/lib/api/route-handler";
import {
  MAX_JSON_BODY_CHAT,
  isBodyTooLargeError,
  parseJsonWithLimit,
} from "@/lib/security/body-limit";
import {
  assertTeamChatUnlocked,
  getTeamChatHistory,
  teamMeetingWeekKey,
  runCouncilTurn,
} from "@/lib/domains/ai";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** GET /api/chat/team — team chat history (Pro / Premium only) */
export const GET = defineRoute(
  { route: "GET /api/chat/team" },
  async ({ user }) => {
    await assertTeamChatUnlocked(user.id);
    const messages = await getTeamChatHistory(user.id);
    return { messages };
  },
);

type TeamPostBody = {
  message?: string;
};

/** POST /api/chat/team — start or continue the weekly council. */
export const POST = defineRoute(
  {
    route: "POST /api/chat/team",
    rateLimit: "team_meeting",
    requireAi: true,
    requireAiConsent: true,
    requireTermsConsent: true,
  },
  async ({ user, request }) => {
    let body: TeamPostBody = {};
    try {
      // Audit 2026-12-26: read the body with the same byte cap as coach chat.
      const raw = await parseJsonWithLimit(request, MAX_JSON_BODY_CHAT);
      if (raw && typeof raw === "object" && !Array.isArray(raw)) {
        const msg = (raw as { message?: unknown }).message;
        if (typeof msg === "string") {
          body = { message: msg };
        }
      }
    } catch (error) {
      // Too large is refused; an empty or unreadable body opens the meeting.
      if (isBodyTooLargeError(error)) throw error;
      body = {};
    }

    const userMessage = body.message?.trim() ? body.message.trim() : undefined;

    if (!userMessage) {
      const week = teamMeetingWeekKey();
      const idempotencyKey = `team_meeting:${user.id}:${week}`;
      return withIdempotency({
        userId: user.id,
        endpoint: "POST /api/chat/team",
        key: idempotencyKey,
        requestBody: { week, kaios: true },
        handler: () => runCouncilTurn({ userId: user.id }),
      });
    }
    return runCouncilTurn({ userId: user.id, userMessage });
  },
);
