import type { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getCreemTrialProductId } from "@/lib/billing/creem-config";
import { applyTier, revokeSubscription } from "@/lib/services/billing-core.service";
import { TRIAL_DAYS } from "@/lib/billing/trial";

/**
 * Paid 7-day trial: one Creem order for $1.99 (CREEM_PRODUCT_TRIAL), paid by
 * card, that grants the `trial` tier (lower limits, see tier_limits) for seven
 * days. It never renews: when the week is over the member picks a plan.
 *
 * The order is mirrored in creem_subscriptions as `trial:<order id>` with
 * status "trial". That status is not "active", so it never keeps another plan
 * alive in revokeSubscription and never blocks buying a plan at checkout.
 * One trial per account: checkout refuses a second one.
 */

type Admin = ReturnType<typeof createAdminSupabaseClient>;

export const TRIAL_PREFIX = "trial:";

export function trialKey(orderId: string): string {
  return `${TRIAL_PREFIX}${orderId}`;
}

export function isTrialProduct(productId: string | undefined): boolean {
  const configured = getCreemTrialProductId();
  return Boolean(configured && productId && productId.trim() === configured);
}

/** True when this account already took the trial or ever had a paid plan. */
export async function trialUsedOrPaid(admin: Admin, userId: string): Promise<boolean> {
  const [{ data: rows, error }, { data: profile, error: profileError }] = await Promise.all([
    admin.from("creem_subscriptions").select("subscription_id").eq("user_id", userId).limit(1),
    admin.from("profiles").select("tier_started_at").eq("id", userId).maybeSingle(),
  ]);
  if (error) throw error;
  if (profileError) throw profileError;
  return Boolean((rows && rows.length > 0) || profile?.tier_started_at);
}

export async function grantTrial(
  admin: Admin,
  args: {
    userId: string;
    orderId: string;
    customerId: string;
    productId: string;
    eventId: string;
    createdAt: string | null;
    now?: number;
  },
): Promise<void> {
  const endsAt = new Date((args.now ?? Date.now()) + TRIAL_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const { error } = await admin.from("creem_subscriptions").upsert(
    {
      subscription_id: trialKey(args.orderId),
      customer_id: args.customerId,
      user_id: args.userId,
      status: "trial",
      product_id: args.productId,
      current_period_end: endsAt,
      canceled_at: null,
      last_event_id: args.eventId,
      last_event_at: args.createdAt,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "subscription_id" },
  );
  if (error) throw error;

  // A member who already has a plan keeps it; the order is only recorded.
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("tier")
    .eq("id", args.userId)
    .maybeSingle();
  if (profileError) throw profileError;
  if (profile?.tier && profile.tier !== "trial") {
    const { data: live } = await admin
      .from("creem_subscriptions")
      .select("subscription_id")
      .eq("user_id", args.userId)
      .in("status", ["active", "scheduled_cancel"])
      .limit(1);
    if (live && live.length > 0) return;
  }
  await applyTier(args.userId, "trial", "monthly", endsAt);
}

/**
 * Full refund / dispute of a trial order. Returns false when the order is not
 * a trial order this server knows. Access ends only while the member is still
 * on the trial tier.
 */
export async function revokeTrial(
  admin: Admin,
  args: { userId: string; orderId: string; status: "refunded" | "disputed"; eventId: string; createdAt: string | null },
): Promise<boolean> {
  const key = trialKey(args.orderId);
  const { data: row, error: readError } = await admin
    .from("creem_subscriptions")
    .select("subscription_id")
    .eq("subscription_id", key)
    .maybeSingle();
  if (readError) throw readError;
  if (!row) return false;

  const { error } = await admin
    .from("creem_subscriptions")
    .update({
      status: args.status,
      last_event_id: args.eventId,
      last_event_at: args.createdAt,
      updated_at: new Date().toISOString(),
    })
    .eq("subscription_id", key);
  if (error) throw error;

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("tier")
    .eq("id", args.userId)
    .maybeSingle();
  if (profileError) throw profileError;
  if (profile?.tier === "trial") await revokeSubscription(args.userId);
  return true;
}
