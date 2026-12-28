import { ApiError } from "@/lib/api/errors";
import { defineDynamicRoute } from "@/lib/api/route-handler";
import { getClientIP } from "@/lib/api-security";
import { getUserDetail } from "@/lib/services/admin.service";
import { recordAdminAction } from "@/lib/services/audit.service";
import { normalizeUserId } from "@/lib/utils/user-id";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/admin/users/:id — one account's plan and activity (no health data). */
export const GET = defineDynamicRoute<{ id: string }>(
  { route: "GET /api/admin/users/:id", auth: "admin" },
  async ({ user, request, params }) => {
    const userId = normalizeUserId(params.id);
    if (!userId) throw new ApiError("VALIDATION_ERROR", "Enter a valid user ID.");
    const detail = await getUserDetail(userId);
    await recordAdminAction({
      adminId: user.id,
      action: "users.read",
      targetType: "user",
      targetId: userId,
      ip: getClientIP(request),
    });
    return detail;
  },
);
