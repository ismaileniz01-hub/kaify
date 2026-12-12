import { ApiError } from "@/lib/api/errors";
import { defineRoute } from "@/lib/api/route-handler";
import { syncGemPurchases } from "@/lib/services/gem-purchase.service";

export const dynamic = "force-dynamic";

/**
 * POST /api/gems/purchases/sync — after an in-app purchase, credit any gem
 * pack RevenueCat knows about that is not credited yet. Idempotent.
 */
export const POST = defineRoute(
  { route: "POST /api/gems/purchases/sync", rateLimit: "billing_checkout" },
  async ({ user }) => {
    try {
      return await syncGemPurchases(user.id);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message === "revenuecat_not_configured") {
        throw new ApiError("SERVICE_UNAVAILABLE", "In-app purchases are not configured.");
      }
      throw new ApiError("SERVICE_UNAVAILABLE", "Could not reach the store. Try again.");
    }
  },
);
