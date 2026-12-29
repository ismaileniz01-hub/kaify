import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { ApiError } from "@/lib/api/errors";
import { logger } from "@/lib/logger";
import { normalizeUserId } from "@/lib/utils/user-id";
import type {
  ProfileRole,
  OnboardingStatus,
  SubscriptionTier,
} from "@/lib/types/database.types";

/**
 * Admin read services. Access is gated by `requireAdmin()` at the route layer;
 * these use the service-role client (RLS bypassed) to aggregate cross-user data.
 */

/** One service-role call site for every read below (K-055). */
function adminDb() {
  return createAdminSupabaseClient();
}

export type AdminUserRow = {
  id: string;
  displayName: string;
  role: ProfileRole;
  /** Null: no plan has ever been bought. */
  tier: SubscriptionTier | null;
  onboardingStatus: OnboardingStatus;
  referralCode: string;
  createdAt: string;
};

export type AdminPage<T> = {
  items: T[];
  limit: number;
  offset: number;
};

/**
 * Ids that match a name, e-mail, invite code or id. Before migration
 * 20261228170000 there is no way to look at e-mail: names and codes only.
 */
async function findUserIds(query: string): Promise<string[]> {
  const admin = adminDb();
  const { data, error } = await admin.rpc("admin_search_users", { p_query: query, p_limit: 30 });
  if (!error) return (data ?? []).map((row) => row.id);

  logger.warn("[admin.service] user search rpc unavailable", { error: error.message });
  const id = normalizeUserId(query);
  if (id) return [id];
  // Commas and brackets are syntax in PostgREST's or(); a name needs neither.
  const text = query.replace(/[,()"'\\%*]/g, " ").trim();
  if (text.length < 2) return [];
  const { data: rows, error: tableError } = await admin
    .from("profiles")
    .select("id")
    .or(`display_name.ilike.%${text}%,referral_code.ilike.${text}`)
    .limit(30);
  if (tableError) {
    logger.error("[admin.service] user search failed", { error: tableError.message });
    throw new ApiError("INTERNAL_ERROR", "Could not search users.");
  }
  return (rows ?? []).map((row) => row.id);
}

export async function listUsers(params: {
  limit: number;
  offset: number;
  query?: string;
}): Promise<AdminPage<AdminUserRow>> {
  const admin = adminDb();
  const query = params.query?.trim() ?? "";
  const ids = query ? await findUserIds(query) : null;
  if (ids?.length === 0) return { items: [], limit: params.limit, offset: params.offset };

  const base = admin
    .from("profiles")
    .select("id, display_name, role, tier, onboarding_status, referral_code, created_at");
  const { data, error } = await (ids ? base.in("id", ids) : base)
    .order("created_at", { ascending: false })
    .range(params.offset, params.offset + params.limit - 1);

  if (error) {
    logger.error("[admin.service] listUsers error", { error: error.message });
    throw new ApiError("INTERNAL_ERROR", "Could not load users.");
  }

  const items: AdminUserRow[] = (data ?? []).map((row) => ({
    id: row.id,
    displayName: row.display_name || (row as { full_name?: string }).full_name || "",
    role: row.role,
    // Legacy `subscription_tier` is never trusted for the plan (audit K-011 d).
    tier: row.tier,
    onboardingStatus: row.onboarding_status,
    referralCode: row.referral_code,
    createdAt: row.created_at,
  }));

  return { items, limit: params.limit, offset: params.offset };
}

/** One account for the person who runs Kaify: plan and activity, never health. */
export type AdminUserDetail = AdminUserRow & {
  email: string | null;
  lastSignInAt: string | null;
  lastActiveAt: string | null;
  billingCycle: string;
  tierStartedAt: string | null;
  tierExpiresAt: string | null;
  countryCode: string;
  locale: string;
  currentStreak: number;
  longestStreak: number;
  freezies: number;
  gems: number;
  supportTicketId: string | null;
};

export async function getUserDetail(userId: string): Promise<AdminUserDetail> {
  const admin = adminDb();
  const [{ data: row, error }, { data: streak }, { data: kai }, { data: ticket }, account] =
    await Promise.all([
      admin
        .from("profiles")
        .select(
          "id, display_name, role, tier, onboarding_status, referral_code, created_at, billing_cycle, tier_started_at, tier_expires_at, country_code, locale, last_meaningful_activity_at",
        )
        .eq("id", userId)
        .maybeSingle(),
      admin
        .from("user_streaks")
        .select("current_streak, longest_streak, freezie_balance")
        .eq("user_id", userId)
        .maybeSingle(),
      admin.from("user_kai_state").select("gem_balance").eq("user_id", userId).maybeSingle(),
      admin
        .from("support_tickets")
        .select("id")
        .eq("user_id", userId)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      admin.auth.admin
        .getUserById(userId)
        .then((res) => res.data.user)
        .catch(() => null),
    ]);

  if (error) {
    logger.error("[admin.service] user detail error", { error: error.message });
    throw new ApiError("INTERNAL_ERROR", "Could not load the user.");
  }
  if (!row) throw new ApiError("NOT_FOUND", "User not found.");

  return {
    id: row.id,
    displayName: row.display_name || "",
    role: row.role,
    tier: row.tier,
    onboardingStatus: row.onboarding_status,
    referralCode: row.referral_code,
    createdAt: row.created_at,
    email: account?.email ?? null,
    lastSignInAt: account?.last_sign_in_at ?? null,
    lastActiveAt: row.last_meaningful_activity_at,
    billingCycle: row.billing_cycle,
    tierStartedAt: row.tier_started_at,
    tierExpiresAt: row.tier_expires_at,
    countryCode: row.country_code,
    locale: row.locale,
    currentStreak: streak?.current_streak ?? 0,
    longestStreak: streak?.longest_streak ?? 0,
    freezies: streak?.freezie_balance ?? 0,
    gems: kai?.gem_balance ?? 0,
    supportTicketId: ticket?.id ?? null,
  };
}

export type AdminReferralRow = {
  id: string;
  referrerId: string;
  referrerName: string;
  referredId: string;
  referredName: string;
  code: string;
  discountApplied: boolean;
  createdAt: string;
};

export async function listReferrals(params: {
  limit: number;
  offset: number;
}): Promise<AdminPage<AdminReferralRow>> {
  const admin = adminDb();

  const { data, error } = await admin
    .from("referrals")
    .select("id, referrer_id, referred_id, code, discount_applied, created_at")
    .order("created_at", { ascending: false })
    .range(params.offset, params.offset + params.limit - 1);

  if (error) {
    logger.error("[admin.service] listReferrals error", { error: error.message });
    throw new ApiError("INTERNAL_ERROR", "Could not load referrals.");
  }

  const ids = [...new Set((data ?? []).flatMap((row) => [row.referrer_id, row.referred_id]))].filter(Boolean);
  const { data: people } = ids.length
    ? await admin.from("profiles").select("id, display_name").in("id", ids)
    : { data: [] };
  const names = new Map((people ?? []).map((p) => [p.id, p.display_name]));

  const items: AdminReferralRow[] = (data ?? []).map((row) => ({
    id: row.id,
    referrerId: row.referrer_id,
    referrerName: names.get(row.referrer_id) ?? "",
    referredId: row.referred_id,
    referredName: names.get(row.referred_id) ?? "",
    code: row.code,
    discountApplied: row.discount_applied,
    createdAt: row.created_at,
  }));

  return { items, limit: params.limit, offset: params.offset };
}
