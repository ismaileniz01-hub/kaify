import { ApiError } from "@/lib/api/errors";
import { defineRoute } from "@/lib/api/route-handler";
import { getClientIP } from "@/lib/api-security";
import { listUsers } from "@/lib/services/admin.service";
import { recordAdminAction } from "@/lib/services/audit.service";
import { paginationQuerySchema } from "@/lib/validations/pagination.schema";

export const runtime = "nodejs";

/** GET /api/admin/users — admin-only paginated user list. */
export const GET = defineRoute(
  { route: "GET /api/admin/users", auth: "admin" },
  async ({ user, request }) => {
    const url = new URL(request.url);
    const query = paginationQuerySchema.safeParse({
      limit: url.searchParams.get("limit") ?? undefined,
      offset: url.searchParams.get("offset") ?? undefined,
    });
    if (!query.success) {
      throw new ApiError("VALIDATION_ERROR", "Invalid query.", query.error.issues);
    }

    const search = (url.searchParams.get("q") ?? "").trim().slice(0, 120);
    const page = await listUsers({
      limit: query.data.limit,
      offset: query.data.offset,
      query: search,
    });

    await recordAdminAction({
      adminId: user.id,
      action: search ? "users.search" : "users.list",
      metadata: { limit: query.data.limit, offset: query.data.offset, found: page.items.length },
      ip: getClientIP(request),
    });

    return page;
  },
);
