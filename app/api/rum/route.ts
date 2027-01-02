import { ApiError } from "@/lib/api/errors";
import { defineRoute } from "@/lib/api/route-handler";
import { logger } from "@/lib/logger";
import { parseJsonWithLimit } from "@/lib/security/body-limit";
import { RUM_MAX_BODY_BYTES, routeShape, rumVitalSchema } from "@/lib/observability/rum";

export const runtime = "nodejs";

/** POST /api/rum — sampled Core Web Vitals beacon (K-117). */
export const POST = defineRoute(
  {
    route: "POST /api/rum",
    auth: "none",
    publicRateLimit: "client_beacon",
    requireCsrf: false,
  },
  async ({ request }) => {
    const raw = await parseJsonWithLimit(request, RUM_MAX_BODY_BYTES).catch(() => null);
    const parsed = rumVitalSchema.safeParse(raw);
    if (!parsed.success) {
      throw new ApiError("VALIDATION_ERROR", "Invalid vital.");
    }
    const vital = parsed.data;
    logger.info("rum.vital", {
      metric: vital.name,
      value: Math.round(vital.name === "CLS" ? vital.value * 1000 : vital.value),
      unit: vital.name === "CLS" ? "cls_x1000" : "ms",
      rating: vital.rating,
      route: routeShape(vital.path),
      navigationType: vital.navigationType,
    });
    return { accepted: true as const };
  },
);
