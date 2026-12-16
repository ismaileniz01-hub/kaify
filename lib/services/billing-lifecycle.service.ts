import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { ApiError } from "@/lib/api/errors";
import { creemProductInfo, getCreemProductId, isCreemServerConfigured } from "@/lib/billing/creem-config";
import {
  cancelCreemSubscription,
  changeCreemSubscriptionProduct,
  listCreemTransactions,
  resumeCreemSubscription,
} from "@/lib/billing/creem-server";
import { currentSubscription, hasPaymentIssue, isLifetimeRow, isTrialRow } from "@/lib/billing/subscription-state";
import { formatTierLabel } from "@/lib/billing/tier-labels";
import { hasPaidPlan } from "@/lib/auth/post-auth-redirect";
import { logger } from "@/lib/logger";
import type { BillingInterval, PlanId } from "@/lib/marketing/pricing-plans";
import { getOwnProfile } from "@/lib/services/profile.service";
import type { SubscriptionTier } from "@/lib/types/database.types";

export type SubscriptionLifecycleDTO = {
  status: string;
  planLabel: string;
  planId: PlanId | null;
  interval: BillingInterval | null;
  paid: boolean;
  /** One-time Premium. An older subscription may still be renewing beside it. */
  lifetime: boolean;
  /** The renewal payment failed. */
  paymentIssue: boolean;
  /** Next automatic payment. */
  renewsAt: string | null;
  endsAt: string | null;
  scheduledChange: string | null;
  scheduledChangeAt: string | null;
  /** A Creem subscription this page can cancel, resume or move. */
  manageable: boolean;
};

const PLAN_OF_TIER: Record<SubscriptionTier, PlanId | null> = {
  trial: null,
  essential: "essential",
  pro: "pro",
  premium_max: "premium",
};

/** Read as the member: row security only returns their own rows. */
async function readSubscription(userId: string) {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("creem_subscriptions")
    .select("subscription_id, status, product_id, current_period_end, updated_at")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(10);
  if (error) throw error;
  const rows = data ?? [];
  // Lifetime Premium outranks any subscription, as in the webhook.
  const lifetime = rows.find((row) => isLifetimeRow(row.subscription_id) && row.status === "active");
  const row = currentSubscription(
    rows.filter((r) => !isLifetimeRow(r.subscription_id) && !isTrialRow(r.subscription_id)),
  );
  const trial = rows.find((r) => isTrialRow(r.subscription_id) && r.status === "trial");
  return { lifetime: Boolean(lifetime), row, trialEndsAt: trial?.current_period_end ?? null };
}

export async function getSubscriptionLifecycle(
  userId: string,
): Promise<SubscriptionLifecycleDTO> {
  const [profile, { lifetime, row, trialEndsAt }] = await Promise.all([getOwnProfile(userId), readSubscription(userId)]);
  const paid = hasPaidPlan(profile);
  const cancelScheduled = row?.status === "scheduled_cancel";
  const running = row?.status === "active" || cancelScheduled;
  const periodEnd = row?.current_period_end ?? null;

  return {
    // Creem keeps a scheduled cancel active until the period ends.
    status: lifetime || cancelScheduled ? "active" : (row?.status ?? (paid ? "active" : "none")),
    planLabel: formatTierLabel(profile.tier),
    planId: profile.tier ? PLAN_OF_TIER[profile.tier] : null,
    interval: lifetime ? null : (creemProductInfo(row?.product_id)?.cycle ?? null),
    paid,
    lifetime,
    paymentIssue: !lifetime && hasPaymentIssue(row),
    renewsAt: row?.status === "active" ? periodEnd : null,
    // The paid trial ends on its own date; it never renews.
    endsAt: cancelScheduled ? periodEnd : profile.tier === "trial" ? trialEndsAt : null,
    scheduledChange: cancelScheduled ? "cancel" : null,
    scheduledChangeAt: cancelScheduled ? periodEnd : null,
    manageable: running,
  };
}

/** The caller's own running subscription; never an id from the client. */
async function requireRunningSubscription(userId: string, statuses: readonly string[]) {
  if (!isCreemServerConfigured()) {
    throw new ApiError("SERVICE_UNAVAILABLE", "Billing is not available right now.");
  }
  const { row } = await readSubscription(userId);
  if (!row || !statuses.includes(row.status)) {
    throw new ApiError("CONFLICT", "There is no subscription to change.");
  }
  return row;
}

async function callCreem<T>(action: string, userId: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    logger.error("[billing] creem action failed", {
      action,
      userId,
      error: error instanceof Error ? error.message : "unknown",
    });
    throw new ApiError("SERVICE_UNAVAILABLE", "The payment provider did not accept the change.");
  }
}

/** Show the new state at once; Creem's webhook then confirms the same value. */
async function mirrorStatus(subscriptionId: string, status: "active" | "scheduled_cancel") {
  const { error } = await createAdminSupabaseClient()
    .from("creem_subscriptions")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("subscription_id", subscriptionId);
  if (error) logger.warn("[billing] status mirror failed", { subscriptionId, error: error.message });
}

/** Stop renewing. Access stays until the end of the paid period. */
export async function cancelAtPeriodEnd(userId: string): Promise<void> {
  const sub = await requireRunningSubscription(userId, ["active"]);
  await callCreem("cancel", userId, () => cancelCreemSubscription(sub.subscription_id, "scheduled"));
  await mirrorStatus(sub.subscription_id, "scheduled_cancel");
}

/** Take back a scheduled cancel. */
export async function resumeSubscription(userId: string): Promise<void> {
  const sub = await requireRunningSubscription(userId, ["scheduled_cancel"]);
  await callCreem("resume", userId, () => resumeCreemSubscription(sub.subscription_id));
  await mirrorStatus(sub.subscription_id, "active");
}

/**
 * Move to another plan with the same billing interval. Access changes when
 * Creem's webhook confirms it, never from this answer alone.
 */
export async function changePlan(userId: string, planId: PlanId): Promise<void> {
  const sub = await requireRunningSubscription(userId, ["active"]);
  const current = creemProductInfo(sub.product_id);
  const productId = current && getCreemProductId(planId, current.cycle);
  if (!productId) throw new ApiError("SERVICE_UNAVAILABLE", "This plan is not available right now.");
  if (productId === sub.product_id) throw new ApiError("CONFLICT", "This is already your plan.");
  const result = await callCreem("change_plan", userId, () =>
    changeCreemSubscriptionProduct(sub.subscription_id, productId),
  );
  if (String(result.status ?? "").toLowerCase() !== "active") {
    logger.error("[billing] plan change not active", { userId, status: result.status });
    throw new ApiError("SERVICE_UNAVAILABLE", "The payment for the new plan did not go through.");
  }
}

export type PaymentDTO = {
  id: string;
  date: string;
  /** Major units, e.g. 24.99. */
  amount: number;
  currency: string;
  status: "paid" | "refunded" | "failed";
};

const REFUNDED = new Set(["refunded", "partialRefund", "chargedBack", "chargeback"]);

/** The member's payments. Only through their own customer row (K-039). */
export async function listPayments(userId: string): Promise<PaymentDTO[]> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("creem_customers")
    .select("customer_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!data?.customer_id || !isCreemServerConfigured()) return [];
  const items = await callCreem("list_payments", userId, () => listCreemTransactions(data.customer_id));
  return items
    .filter((tx) => tx.status !== "pending" && tx.status !== "void")
    .map((tx) => ({
      id: tx.id,
      date: new Date(tx.created_at).toISOString(),
      amount: (tx.amount_paid ?? tx.amount) / 100,
      currency: tx.currency,
      status: tx.status === "paid" ? "paid" : REFUNDED.has(tx.status) ? "refunded" : "failed",
    }));
}
