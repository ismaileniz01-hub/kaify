import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ApiError } from "@/lib/api/errors";
import { getOptionalIdempotencyKey } from "@/lib/api/idempotency";
import { withIdempotency } from "@/lib/api/idempotency-store";
import { defineRoute } from "@/lib/api/route-handler";
import { PAID_APP_ICON_IDS } from "@/lib/app-icons";
import { buyAppIcon } from "@/lib/domains/market";

export const dynamic = "force-dynamic";

const schema = z.object({ icon: z.enum(PAID_APP_ICON_IDS) });

/** POST /api/market/icons — buy an alternate app icon with gems (K-122). */
export const POST = defineRoute(
  { route: "POST /api/market/icons", requireCsrf: true },
  async ({ user, request }) => {
    const idempotencyKey = getOptionalIdempotencyKey(request);
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      throw new ApiError("VALIDATION_ERROR", "Invalid icon.", parsed.error.issues);
    }
    return withIdempotency({
      userId: user.id,
      endpoint: "POST /api/market/icons",
      key: idempotencyKey,
      requestBody: parsed.data,
      handler: () => buyAppIcon(user.id, parsed.data.icon, idempotencyKey ?? randomUUID()),
    });
  },
);
