import { z } from "zod";
import { ApiError } from "@/lib/api/errors";
import { defineRoute } from "@/lib/api/route-handler";
import { listSessionDevices, revokeSessionDevice } from "@/lib/services/session-devices.service";

export const dynamic = "force-dynamic";

/** GET /api/session/devices — where this account is signed in. */
export const GET = defineRoute({ route: "GET /api/session/devices" }, async () =>
  listSessionDevices(),
);

const revokeSchema = z.object({ id: z.string().uuid() }).strict();

/** DELETE /api/session/devices — sign one other device out. */
export const DELETE = defineRoute({ route: "DELETE /api/session/devices" }, async ({ request }) => {
  const parsed = revokeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    throw new ApiError("VALIDATION_ERROR", "Invalid device.", parsed.error.issues);
  }
  return revokeSessionDevice(parsed.data.id);
});
