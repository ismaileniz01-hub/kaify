import { defineRoute } from "@/lib/api/route-handler";
import { getAnalyticsBundle } from "@/lib/services/analytics.service";

export const dynamic = "force-dynamic";

/**
 * GET /api/analytics — today's stats + weekly steps. Read from the database
 * every time: health values may not be copied to the outside cache.
 */
export const GET = defineRoute(
  { route: "GET /api/analytics" },
  async ({ user }) => getAnalyticsBundle(user.id),
);
