import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { writeProfileWithLegacyMirror } from "@/lib/services/profile-legacy-write";
import type { SubscriptionTier } from "@/lib/types/database.types";
import { logger } from "@/lib/logger";
import { minimizeBillingPayload } from "@/lib/privacy/billing-payload";

/**
 * Provider-neutral billing primitives used by the Creem webhook: entitlement
 * writes and the billing_events claim (idempotent webhook processing).
 * Paddle was removed on 2026-12-05; its tables stay as history.
 */

type BillingCycle = "monthly" | "yearly";

export async function applyTier(
  userId: string,
  tier: SubscriptionTier,
  billingCycle: BillingCycle,
  expiresAt: string | null,
): Promise<void> {
  const admin = createAdminSupabaseClient();
  const { error } = await admin.rpc("apply_subscription", {
    p_user_id: userId,
    p_tier: tier,
    p_billing_cycle: billingCycle,
    p_expires_at: expiresAt,
  });
  if (error) {
    logger.error("[billing] apply_subscription failed", {
      userId,
      tier,
      error: error.message,
    });
    throw error;
  }
}

export async function revokeSubscription(userId: string): Promise<void> {
  const admin = createAdminSupabaseClient();

  // A live Creem subscription keeps access (plan change, or an old
  // subscription ending); scheduled_cancel still runs until period end.
  const { data: creemRows, error: creemError } = await admin
    .from("creem_subscriptions")
    .select("subscription_id")
    .eq("user_id", userId)
    .in("status", ["active", "scheduled_cancel"])
    .limit(1);
  if (creemError) {
    logger.error("[billing] revoke creem active-sub check failed", {
      userId,
      error: creemError.message,
    });
    throw creemError;
  }
  if (creemRows && creemRows.length > 0) {
    logger.info("[billing] skip revoke; active Creem subscription exists", {
      userId,
      keep: creemRows[0]?.subscription_id,
    });
    return;
  }

  // K-011: legacy subscription_tier is mirrored only where that column exists.
  // tier_started_at stays: it records that this member paid once, so the app
  // can tell an ended plan (sign out, "subscription ended") from never-paid.
  // apply_subscription stamps a fresh start date when they subscribe again.
  const { error } = await writeProfileWithLegacyMirror(
    { tier: null, tier_expires_at: null },
    (payload) => admin.from("profiles").update(payload as never).eq("id", userId),
  );
  if (error) {
    logger.error("[billing] revoke_subscription failed", {
      userId,
      error: error.message,
    });
    throw error;
  }
}

type BillingEventRow = {
  provider_event_id: string;
  event_name: string;
  user_id: string | null;
  payload: unknown;
  subscription_id?: string | null;
  customer_email?: string | null;
  processed_at?: string | null;
};

type ClaimResult = "acquired" | "already_done" | "retry";

type BillingEventsDb = {
  from: (table: "billing_events") => {
    insert: (
      row: BillingEventRow,
    ) => Promise<{ error: { code?: string; message: string } | null }>;
    update: (row: Partial<BillingEventRow>) => {
      eq: (
        column: string,
        value: string,
      ) => Promise<{ error: { code?: string; message: string } | null }>;
    };
    delete: () => {
      eq: (
        column: string,
        value: string,
      ) => {
        is: (
          column: string,
          value: null,
        ) => Promise<{ error: { code?: string; message: string } | null }>;
      };
    };
    select: (columns: string) => {
      eq: (
        column: string,
        value: string,
      ) => {
        maybeSingle: () => Promise<{
          data: { processed_at: string | null; created_at?: string | null } | null;
          error: { code?: string; message: string } | null;
        }>;
      };
    };
  };
};

const STALE_BILLING_CLAIM_MS = 2 * 60 * 1000;

/**
 * Acquires a webhook event claim with processed_at=null.
 * finalized only after successful handling — failed attempts can retry.
 */
export async function claimBillingEvent(
  admin: ReturnType<typeof createAdminSupabaseClient>,
  eventId: string,
  eventType: string,
  userId: string | null,
  payload: unknown,
  extras?: { subscriptionId?: string | null; customerEmail?: string | null },
): Promise<ClaimResult> {
  const billingDb = admin as unknown as BillingEventsDb;

  const insertRow = () =>
    billingDb.from("billing_events").insert({
      provider_event_id: eventId,
      event_name: eventType,
      user_id: userId,
      payload: minimizeBillingPayload(payload),
      subscription_id: extras?.subscriptionId ?? null,
      customer_email: null,
      processed_at: null,
    });

  const { error } = await insertRow();

  if (!error) return "acquired";
  if (error.code !== "23505") throw error;

  const { data: existing, error: readError } = await billingDb
    .from("billing_events")
    .select("processed_at, created_at")
    .eq("provider_event_id", eventId)
    .maybeSingle();
  if (readError) throw readError;
  if (existing?.processed_at) return "already_done";

  const created = Date.parse(String(existing?.created_at ?? ""));
  if (Number.isFinite(created) && Date.now() - created > STALE_BILLING_CLAIM_MS) {
    await billingDb
      .from("billing_events")
      .delete()
      .eq("provider_event_id", eventId)
      .is("processed_at", null);
    const retry = await insertRow();
    if (!retry.error) return "acquired";
    if (retry.error.code === "23505") return "retry";
    throw retry.error;
  }
  return "retry";
}

export async function finalizeBillingEvent(
  admin: ReturnType<typeof createAdminSupabaseClient>,
  eventId: string,
): Promise<void> {
  const billingDb = admin as unknown as BillingEventsDb;
  const { error } = await billingDb
    .from("billing_events")
    .update({ processed_at: new Date().toISOString() })
    .eq("provider_event_id", eventId);
  if (error) throw error;
}

/** Drop an unfinished claim so the provider can replay the event. */
export async function releaseBillingEvent(
  admin: ReturnType<typeof createAdminSupabaseClient>,
  eventId: string,
): Promise<void> {
  const billingDb = admin as unknown as BillingEventsDb;
  const { error } = await billingDb
    .from("billing_events")
    .delete()
    .eq("provider_event_id", eventId)
    .is("processed_at", null);
  if (error) {
    logger.error("[billing] release claim failed", {
      eventId,
      error: error.message,
    });
  }
}
