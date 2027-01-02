import { z } from "zod";
import { cookies } from "next/headers";
import { ApiError } from "@/lib/api/errors";
import { defineRoute } from "@/lib/api/route-handler";
import { requireAdminRole } from "@/lib/api/admin-role";
import { getClientIP } from "@/lib/api-security";
import {
  ADMIN_HUB_COOKIE_NAME,
  adminHubCookieOptions,
  missingAdminHubSettings,
  mintAdminHubToken,
  verifyAdminHubPassword,
} from "@/lib/auth/admin-hub-session";
import { assertAal2IfEnrolled } from "@/lib/auth/mfa-server";
import { resolveServerAuth } from "@/lib/supabase/server";
import { isFieldEncryptionEnabled } from "@/lib/security/field-crypto";
import { recordAdminAction } from "@/lib/services/audit.service";

const schema = z.object({
  password: z.string().min(1).max(128),
});

/** POST /api/admin/hub/verify — unlock admin hub with operator password. */
export const POST = defineRoute(
  {
    route: "POST /api/admin/hub/verify",
    auth: "user",
    rateLimit: "admin_hub",
    requireCsrf: true,
  },
  async ({ user, request }) => {
    const raw = await request.json().catch(() => null);
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      throw new ApiError("VALIDATION_ERROR", "Invalid password.", parsed.error.issues);
    }

    await requireAdminRole();

    // Every failure below used to read as "you don't have permission", so a
    // missing server setting looked like a wrong password (Dec 20). Each now
    // has its own reason; only a verified admin gets this far.
    const missing = missingAdminHubSettings();
    if (missing.length) {
      throw new ApiError("SERVICE_UNAVAILABLE", "The Admin Hub is not set up on the server.", {
        reason: "hub_not_configured",
        missing,
      });
    }

    if (!verifyAdminHubPassword(parsed.data.password)) {
      // Failed unlocks are audited too (K-094): a run of them is a signal.
      await recordAdminAction({
        adminId: user.id,
        action: "admin_hub.unlock_failed",
        targetType: "session",
        targetId: user.id,
        ip: getClientIP(request),
      });
      throw new ApiError("FORBIDDEN", "Wrong password.", { reason: "wrong_password" });
    }

    // Admin pages need AAL2 when the account has an authenticator app; say so
    // here instead of letting every tab fail with a permission error.
    const auth = await resolveServerAuth(request);
    try {
      assertAal2IfEnrolled(auth ?? { accessToken: "", verifiedTotp: true });
    } catch {
      throw new ApiError("STEP_UP_REQUIRED", "Verify with your authenticator app first.", {
        reason: "mfa_required",
      });
    }

    const jar = await cookies();
    jar.set(
      ADMIN_HUB_COOKIE_NAME,
      await mintAdminHubToken(user.id),
      adminHubCookieOptions(),
    );

    await recordAdminAction({
      adminId: user.id,
      action: "admin_hub.unlock",
      targetType: "session",
      targetId: user.id,
      ip: getClientIP(request),
    });

    return { unlocked: true, encryptionOff: !isFieldEncryptionEnabled() };
  },
);
