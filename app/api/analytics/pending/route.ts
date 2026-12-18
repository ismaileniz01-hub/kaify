import { defineRoute } from "@/lib/api/route-handler";
import { listOpenPendingAnalytics } from "@/lib/services/analytics-confirmation.service";

export const dynamic = "force-dynamic";

/** GET /api/analytics/pending — cards still waiting for a yes or no (last 24h). */
export const GET = defineRoute(
  // K-065: the cards hold meal and workout numbers, which are health data.
  { route: "GET /api/analytics/pending", auth: "user", requireAiConsent: true },
  async ({ user }) => {
    const items = await listOpenPendingAnalytics(user.id);
    return { items };
  },
);
