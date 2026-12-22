import { assertAdminHubUnlocked, requireAdminRole } from "@/lib/api/admin-role";
import type { AuthedUser } from "@/lib/api/auth-guard";
import { requireAdminMfa } from "@/lib/auth/mfa-server";

/**
 * Admin role (+ ADMIN_EMAIL), hub password, then an authenticator app (AAL2).
 * The hub gate checks the same thing first and links to the setup page, so a
 * missing app never surfaces as "You don't have permission to do this."
 */
export async function requireAdmin(): Promise<AuthedUser> {
  const user = await requireAdminRole();
  await assertAdminHubUnlocked(user.id);
  await requireAdminMfa();
  return user;
}
