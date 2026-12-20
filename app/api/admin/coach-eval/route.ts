import { after } from "next/server";
import { ApiError } from "@/lib/api/errors";
import { defineRoute } from "@/lib/api/route-handler";
import { getClientIP } from "@/lib/api-security";
import { recordAdminAction } from "@/lib/services/audit.service";
import {
  executeCoachEvalRun,
  latestCoachEvalRun,
  startCoachEvalRun,
} from "@/lib/services/coach-eval-runs.service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** GET /api/admin/coach-eval — the latest coach eval run (progress or report). */
export const GET = defineRoute(
  { route: "GET /api/admin/coach-eval", auth: "admin" },
  async () => ({ run: await latestCoachEvalRun() }),
);

/**
 * POST /api/admin/coach-eval — starts the live coach eval on the server with
 * the server's own Anthropic key (about $1.25). One run at a time.
 */
export const POST = defineRoute(
  { route: "POST /api/admin/coach-eval", auth: "admin", requireCsrf: true },
  async ({ user, request }) => {
    const result = await startCoachEvalRun(user.id);
    if (!result.started) {
      throw new ApiError(
        "CONFLICT",
        result.reason === "already_running"
          ? "A coach eval is already running."
          : "The server has no Anthropic key.",
      );
    }
    await recordAdminAction({
      adminId: user.id,
      action: "coach_eval.start",
      metadata: { runId: result.run.id },
      ip: getClientIP(request),
    });
    after(() => executeCoachEvalRun(result.run.id));
    return { run: result.run };
  },
);
