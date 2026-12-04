import { ApiError } from "@/lib/api/errors";
import { getPaddleServerClient, isPaddleServerConfigured } from "@/lib/billing/paddle-server";
import { logger } from "@/lib/logger";
import { isCreemServerConfigured } from "@/lib/billing/creem-config";
import {
  cancelCreemSubscription,
  createCreemPortalLink,
  getCreemSubscription,
} from "@/lib/billing/creem-server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

/**
 * Mint a Paddle-hosted customer portal session for the signed-in Kaify Ai user.
 * Customer ID is resolved server-side from mirrored webhook state — never from the client.
 */
export async function createCustomerPortalUrl(userId: string): Promise<string> {
  // Creem customers (new provider) get the Creem portal; Paddle stays for
  // subscribers from before the switch.
  const creemAdmin = createAdminSupabaseClient();
  const { data: creemCustomer, error: creemError } = await creemAdmin
    .from("creem_customers")
    .select("customer_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (creemError) throw creemError;
  // K-039: a subscription can belong to this user while its Creem customer
  // stays linked to another account (customers are never moved).
  let creemCustomerId = creemCustomer?.customer_id ?? null;
  if (!creemCustomerId) {
    const { data: creemSub, error: creemSubError } = await creemAdmin
      .from("creem_subscriptions")
      .select("customer_id")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (creemSubError) throw creemSubError;
    creemCustomerId = creemSub?.customer_id ?? null;
  }
  if (creemCustomerId) {
    if (!isCreemServerConfigured()) {
      throw new ApiError("SERVICE_UNAVAILABLE", "Billing portal is not configured yet.");
    }
    return createCreemPortalLink(creemCustomerId);
  }

  if (!isPaddleServerConfigured()) {
    throw new ApiError(
      "SERVICE_UNAVAILABLE",
      "Billing portal is not configured yet.",
    );
  }

  const admin = createAdminSupabaseClient();
  const { data: customer, error: customerError } = await admin
    .from("paddle_customers")
    .select("customer_id")
    .eq("user_id", userId)
    .maybeSingle();

  if (customerError) throw customerError;
  if (!customer?.customer_id) {
    throw new ApiError(
      "NOT_FOUND",
      "No Paddle customer is linked to this account yet. Complete a purchase first.",
    );
  }

  const { data: subscriptions, error: subError } = await admin
    .from("paddle_subscriptions")
    .select("subscription_id, status")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });

  if (subError) throw subError;

  // Billing moved to Creem: a Paddle customer whose subscriptions all ended
  // has nothing left to manage there (and old sandbox customers make Paddle
  // reject the call). Plans granted without a purchase land here too.
  const subscriptionIds = (subscriptions ?? [])
    .filter((row) => !isAlreadyCanceledStatus(row.status))
    .map((row) => row.subscription_id)
    .filter((id): id is string => typeof id === "string" && id.length > 0);
  if (subscriptionIds.length === 0) {
    throw new ApiError("NOT_FOUND", "No paid subscription is billed to this account.");
  }

  const paddle = getPaddleServerClient();
  let session: Awaited<ReturnType<typeof paddle.customerPortalSessions.create>>;
  try {
    session = await paddle.customerPortalSessions.create(
      customer.customer_id,
      subscriptionIds,
    );
  } catch (error) {
    logger.warn("[billing] paddle portal session failed", {
      error: error instanceof Error ? error.message : "unknown",
    });
    throw new ApiError("SERVICE_UNAVAILABLE", "Billing portal is unavailable right now.");
  }

  const url = session.urls?.general?.overview;
  if (!url) {
    throw new ApiError(
      "INTERNAL_ERROR",
      "Paddle did not return a portal URL.",
    );
  }
  return url;
}

function isAlreadyCanceledStatus(status: string | null | undefined): boolean {
  const normalized = (status ?? "").trim().toLowerCase();
  return normalized === "canceled" || normalized === "cancelled";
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

const PADDLE_ENDED = new Set(["canceled", "cancelled"]);
const CREEM_ENDED = new Set(["canceled", "cancelled", "expired"]);

/**
 * Stop live Paddle billing before the auth user is erased.
 * No-ops when the account has no mirrored subscriptions.
 */
export async function cancelUserSubscriptionsImmediately(
  userId: string,
): Promise<void> {
  await cancelCreemSubscriptionsImmediately(userId);
  const admin = createAdminSupabaseClient();
  const { data: rows, error } = await admin
    .from("paddle_subscriptions")
    .select("subscription_id, status")
    .eq("user_id", userId);

  if (error) throw error;

  const liveIds = (rows ?? [])
    .filter(
      (row) =>
        typeof row.subscription_id === "string" &&
        row.subscription_id.length > 0 &&
        !isAlreadyCanceledStatus(row.status),
    )
    .map((row) => row.subscription_id as string);

  if (liveIds.length === 0) return;

  if (!isPaddleServerConfigured()) {
    throw new ApiError(
      "SERVICE_UNAVAILABLE",
      "Cannot stop billing before deleting this account. Open Manage billing, or try again later.",
    );
  }

  const paddle = getPaddleServerClient();
  const failures: string[] = [];

  for (const subscriptionId of liveIds) {
    try {
      await paddle.subscriptions.cancel(subscriptionId, {
        effectiveFrom: "immediately",
      });
    } catch (error) {
      const ended = await providerConfirmsEnded(
        async () => (await paddle.subscriptions.get(subscriptionId)).status,
        PADDLE_ENDED,
      );
      if (ended) continue;
      logger.error("[billing] cancel on delete failed", {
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

/** Stop live Creem billing before the auth user is erased. */
async function cancelCreemSubscriptionsImmediately(userId: string): Promise<void> {
  const admin = createAdminSupabaseClient();
  const { data: rows, error } = await admin
    .from("creem_subscriptions")
    .select("subscription_id, status")
    .eq("user_id", userId);
  if (error) throw error;

  const ended = new Set(["canceled", "cancelled", "expired", "refunded", "disputed"]);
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
