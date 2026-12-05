import { ApiError } from "@/lib/api/errors";
import { logger } from "@/lib/logger";
import { isCreemServerConfigured } from "@/lib/billing/creem-config";
import {
  cancelCreemSubscription,
  createCreemPortalLink,
  getCreemSubscription,
} from "@/lib/billing/creem-server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

/**
 * Mint a Creem customer portal link for the signed-in Kaify Ai user.
 * Customer ID is resolved server-side from mirrored webhook state — never from the client.
 */
export async function createCustomerPortalUrl(userId: string): Promise<string> {
  const creemAdmin = createAdminSupabaseClient();
  const { data: creemCustomer, error: creemError } = await creemAdmin
    .from("creem_customers")
    .select("customer_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (creemError) throw creemError;
  // K-039 review: never fall back to creem_subscriptions.customer_id. Creem
  // reuses a customer by email, so a subscription bought with someone else's
  // email carries their customer id and its portal would expose their billing.
  const creemCustomerId = creemCustomer?.customer_id ?? null;
  if (creemCustomerId) {
    if (!isCreemServerConfigured()) {
      throw new ApiError("SERVICE_UNAVAILABLE", "Billing portal is not configured yet.");
    }
    return createCreemPortalLink(creemCustomerId);
  }

  // Paddle was removed (2026-12-05): Creem is the only billing provider.
  throw new ApiError("NOT_FOUND", "No paid subscription is billed to this account.");
}

/**
 * K-044: a failed cancel counts as done only when the provider itself now
 * reports the subscription as ended. Matching words like "not found" or "404"
 * in the error message treated a wrong endpoint, an outage, or an unrelated
 * error as success, and the account was deleted while billing continued.
 */
async function providerConfirmsEnded(
  read: () => Promise<string | null | undefined>,
  ended: ReadonlySet<string>,
): Promise<boolean> {
  try {
    const status = (await read())?.trim().toLowerCase() ?? "";
    return ended.has(status);
  } catch {
    return false;
  }
}

const CREEM_ENDED = new Set(["canceled", "cancelled", "expired"]);

/** Stop live billing before the auth user is erased (Creem). */
export async function cancelUserSubscriptionsImmediately(
  userId: string,
): Promise<void> {
  await cancelCreemSubscriptionsImmediately(userId);
}

/** Stop live Creem billing before the auth user is erased. */
async function cancelCreemSubscriptionsImmediately(userId: string): Promise<void> {
  const admin = createAdminSupabaseClient();
  const { data: rows, error } = await admin
    .from("creem_subscriptions")
    .select("subscription_id, status")
    .eq("user_id", userId);
  if (error) throw error;

  // Refunded/disputed rows can still be live at Creem: cancel them too.
  const ended = new Set(["canceled", "cancelled", "expired"]);
  const liveIds = (rows ?? [])
    .filter((row) => row.subscription_id && !ended.has((row.status ?? "").toLowerCase()))
    .map((row) => row.subscription_id);
  if (liveIds.length === 0) return;

  if (!isCreemServerConfigured()) {
    throw new ApiError(
      "SERVICE_UNAVAILABLE",
      "Cannot stop billing before deleting this account. Open Manage billing, or try again later.",
    );
  }

  const failures: string[] = [];
  for (const subscriptionId of liveIds) {
    try {
      await cancelCreemSubscription(subscriptionId, "immediate");
    } catch (error) {
      const ended = await providerConfirmsEnded(
        async () => {
          const sub = await getCreemSubscription(subscriptionId);
          return typeof sub.status === "string" ? sub.status : null;
        },
        CREEM_ENDED,
      );
      if (ended) continue;
      logger.error("[billing] creem cancel on delete failed", {
        userId,
        subscriptionId,
        error: error instanceof Error ? error.message : "unknown",
      });
      failures.push(subscriptionId);
    }
  }
  if (failures.length > 0) {
    throw new ApiError(
      "CONFLICT",
      "Could not stop billing. Cancel your plan in Manage billing, then delete the account.",
    );
  }
}
