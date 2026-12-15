import { defineRoute } from "@/lib/api/route-handler";
import { listPayments } from "@/lib/services/billing-lifecycle.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/billing/payments — the signed-in member's own Creem payments. */
export const GET = defineRoute(
  { route: "GET /api/billing/payments" },
  async ({ user }) => listPayments(user.id),
);
