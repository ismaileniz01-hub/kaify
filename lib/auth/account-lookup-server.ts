import { logger } from "@/lib/logger";
import { getSupabaseServerEnv } from "@/lib/supabase/env";

export type AccountLookup = "found" | "missing" | "unknown";

type AdminUser = {
  email?: string | null;
  email_confirmed_at?: string | null;
  confirmed_at?: string | null;
};

const PAGE_SIZE = 50;

/**
 * Whether a sign-in-ready account owns this address: an auth user whose email
 * was proven by a code, a link or an identity provider. The unconfirmed rows
 * that the OTP flow creates for any typed address do not count, so typing an
 * address once never turns it into "registered".
 *
 * GoTrue's admin `filter` is a substring match, so the exact address is picked
 * out here. Anything uncertain (an outage, more partial matches than one page
 * holds) answers "unknown" and the caller keeps the old behaviour: a member is
 * never locked out because this lookup failed.
 */
export async function lookupConfirmedAccount(email: string): Promise<AccountLookup> {
  const target = email.trim().toLowerCase();
  try {
    const { url, serviceRoleKey } = getSupabaseServerEnv();
    const query = new URLSearchParams({
      filter: target,
      page: "1",
      per_page: String(PAGE_SIZE),
    });
    const response = await fetch(`${url}/auth/v1/admin/users?${query}`, {
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) {
      logger.warn("account lookup failed", { status: response.status });
      return "unknown";
    }
    const body = (await response.json()) as { users?: AdminUser[] };
    const users = Array.isArray(body.users) ? body.users : [];
    const match = users.find((user) => user.email?.toLowerCase() === target);
    if (match) {
      return match.email_confirmed_at || match.confirmed_at ? "found" : "missing";
    }
    return users.length >= PAGE_SIZE ? "unknown" : "missing";
  } catch (error) {
    logger.warn("account lookup errored", {
      message: error instanceof Error ? error.message : "unknown",
    });
    return "unknown";
  }
}
