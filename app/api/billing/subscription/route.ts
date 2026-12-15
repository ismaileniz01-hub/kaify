import { z } from "zod";
import { ApiError } from "@/lib/api/errors";
import { defineRoute } from "@/lib/api/route-handler";
import { parseJsonWithLimit } from "@/lib/security/body-limit";
import {
  cancelAtPeriodEnd,
  changePlan,
  getSubscriptionLifecycle,
  resumeSubscription,
} from "@/lib/services/billing-lifecycle.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const cancelSchema = z.object({ action: z.enum(["cancel", "resume"]) });
const planSchema = z.object({ planId: z.enum(["essential", "pro", "premium"]) });

async function body<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  const parsed = schema.safeParse(await parseJsonWithLimit(request, 1024));
  if (!parsed.success) throw new ApiError("VALIDATION_ERROR", "Unknown membership change.");
  return parsed.data;
}

/**
 * POST /api/billing/subscription — stop or keep renewing. Canceling must stay
 * easy and can be taken back, so it needs no extra identity check.
 */
export const POST = defineRoute(
  { route: "POST /api/billing/subscription", auth: "user", rateLimit: "billing_checkout", requireCsrf: true },
  async ({ user, request }) => {
    const { action } = await body(request, cancelSchema);
    await (action === "cancel" ? cancelAtPeriodEnd : resumeSubscription)(user.id);
    return getSubscriptionLifecycle(user.id);
  },
);

/** PATCH /api/billing/subscription — move to another plan (moves money). */
export const PATCH = defineRoute(
  {
    route: "PATCH /api/billing/subscription",
    auth: "user",
    rateLimit: "billing_checkout",
    requireCsrf: true,
    sensitiveAction: true,
  },
  async ({ user, request }) => {
    const { planId } = await body(request, planSchema);
    await changePlan(user.id, planId);
    return { accepted: true };
  },
);
