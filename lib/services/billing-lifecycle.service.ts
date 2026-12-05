import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { formatTierLabel } from "@/lib/billing/tier-labels";
import { hasPaidPlan } from "@/lib/auth/post-auth-redirect";
import { getOwnProfile } from "@/lib/services/profile.service";

export type SubscriptionLifecycleDTO = {
  status: string;
  planLabel: string;
  paid: boolean;
  endsAt: string | null;
  scheduledChange: string | null;
  scheduledChangeAt: string | null;
};

export async function getSubscriptionLifecycle(
  userId: string,
): Promise<SubscriptionLifecycleDTO> {
  const profile = await getOwnProfile(userId);
  const admin = createAdminSupabaseClient();
  const { data, error } = await admin
    .from("creem_subscriptions")
    .select("status, current_period_end, updated_at")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  const cancelScheduled = data?.status === "scheduled_cancel";

  return {
    // Creem keeps a scheduled cancel active until the period ends.
    status: cancelScheduled
      ? "active"
      : (data?.status ?? (hasPaidPlan(profile) ? "active" : "none")),
    planLabel: formatTierLabel(profile.tier),
    paid: hasPaidPlan(profile),
    endsAt: cancelScheduled ? (data?.current_period_end ?? null) : null,
    scheduledChange: cancelScheduled ? "cancel" : null,
    scheduledChangeAt: cancelScheduled ? (data?.current_period_end ?? null) : null,
  };
}
