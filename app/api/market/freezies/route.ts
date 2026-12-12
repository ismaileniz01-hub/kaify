import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ApiError } from "@/lib/api/errors";
import { getOptionalIdempotencyKey } from "@/lib/api/idempotency";
import { withIdempotency } from "@/lib/api/idempotency-store";
import { defineRoute } from "@/lib/api/route-handler";
import { buyFreezies } from "@/lib/domains/market";

export const dynamic = "force-dynamic";

const schema = z.object({ offer: z.enum(["single", "triple"]) });

/** POST /api/market/freezies — buy freezies with gems (K-121). */
export const POST = defineRoute(
  { route: "POST /api/market/freezies", requireCsrf: true },
  async ({ user, request }) => {
    const idempotencyKey = getOptionalIdempotencyKey(request);
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      throw new ApiError("VALIDATION_ERROR", "Invalid offer.", parsed.error.issues);
    }
    return withIdempotency({
      userId: user.id,
      endpoint: "POST /api/market/freezies",
      key: idempotencyKey,
      requestBody: parsed.data,
      handler: () => buyFreezies(user.id, parsed.data.offer, idempotencyKey ?? randomUUID()),
    });
  },
);
