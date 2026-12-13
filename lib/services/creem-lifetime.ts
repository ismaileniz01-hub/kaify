import type { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { creemProductInfo, getCreemOneTimeProductId } from "@/lib/billing/creem-config";
import { applyTier, revokeSubscription } from "@/lib/services/billing-core.service";

/**
 * Lifetime Premium: the one-time Creem order (CREEM_PRODUCT_ONE_TIME) grants
 * premium_max with no expiry. It is mirrored in creem_subscriptions as
 * `lifetime:<order id>` with status "active", so:
 * - revokeSubscription keeps access when another subscription ends;
 * - later subscription events re-apply Premium without an expiry;
 * - a full refund or a dispute of that order marks it refunded/disputed and
 *   falls back to any other live subscription, or revokes.
 * No new table: this ships without a migration.
 */

type Admin = ReturnType<typeof createAdminSupabaseClient>;

export const LIFETIME_PREFIX = "lifetime:";

export function lifetimeKey(orderId: string): string {
  return `${LIFETIME_PREFIX}${orderId}`;
}

export function isLifetimeProduct(productId: string | undefined): boolean {
  const configured = getCreemOneTimeProductId();
  return Boolean(configured && productId && productId.trim() === configured);
}

/** Order id of a checkout.completed or refund/dispute event, if any. */
export function orderIdOf(object: Record<string, unknown>): string | undefined {
  const order = object.order;
  if (typeof order === "string" && order.trim()) return order.trim();
  if (order && typeof order === "object") {
    const id = (order as Record<string, unknown>).id;
    if (typeof id === "string" && id.trim()) return id.trim();
  }
  return undefined;
}

/** Product id of a one-time checkout (checkout.product or order.product). */
export function orderProductIdOf(object: Record<string, unknown>): string | undefined {
  const ref = (value: unknown): string | undefined => {
    if (typeof value === "string" && value.trim()) return value.trim();
    if (value && typeof value === "object") {
      const id = (value as Record<string, unknown>).id;
      if (typeof id === "string" && id.trim()) return id.trim();
    }
    return undefined;
  };
  const order = object.order && typeof object.order === "object" ? (object.order as Record<string, unknown>) : null;
  return ref(object.product) ?? ref(order?.product);
}

/** False only when Creem says the order is not paid yet. */
export function orderIsPaid(object: Record<string, unknown>): boolean {
  const order = object.order && typeof object.order === "object" ? (object.order as Record<string, unknown>) : null;
  const status = typeof order?.status === "string" ? order.status.toLowerCase() : "";
  return status === "" || status === "paid" || status === "completed";
}

export async function hasActiveLifetime(admin: Admin, userId: string): Promise<boolean> {
  const { data, error } = await admin
    .from("creem_subscriptions")
    .select("subscription_id")
    .eq("user_id", userId)
    .like("subscription_id", `${LIFETIME_PREFIX}%`)
    .eq("status", "active")
    .limit(1);
  if (error) throw error;
  return Boolean(data && data.length > 0);
}

export async function grantLifetime(
  admin: Admin,
  args: { userId: string; orderId: string; customerId: string; productId: string; eventId: string; createdAt: string | null },
): Promise<void> {
  const { error } = await admin.from("creem_subscriptions").upsert(
    {
      subscription_id: lifetimeKey(args.orderId),
      customer_id: args.customerId,
      user_id: args.userId,
      status: "active",
      product_id: args.productId,
      current_period_end: null,
      canceled_at: null,
      last_event_id: args.eventId,
      last_event_at: args.createdAt,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "subscription_id" },
  );
  if (error) throw error;
  await applyTier(args.userId, "premium_max", "yearly", null);
}

/**
 * Full refund / dispute of a lifetime order. Returns false when the order is
 * not a lifetime order this server knows.
 */
export async function revokeLifetime(
  admin: Admin,
  args: { userId: string; orderId: string; status: "refunded" | "disputed"; eventId: string; createdAt: string | null },
): Promise<boolean> {
  const key = lifetimeKey(args.orderId);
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

  if (await hasActiveLifetime(admin, args.userId)) return true;

  // Fall back to a live subscription's own tier and period, else revoke.
  const { data: live, error: liveError } = await admin
    .from("creem_subscriptions")
    .select("subscription_id, product_id, current_period_end")
    .eq("user_id", args.userId)
    .in("status", ["active", "scheduled_cancel"])
    .limit(5);
  if (liveError) throw liveError;
  for (const sub of live ?? []) {
    const info = creemProductInfo(String(sub.product_id ?? ""));
    if (info) {
      await applyTier(args.userId, info.tier, info.cycle, (sub.current_period_end as string | null) ?? null);
      return true;
    }
  }
  await revokeSubscription(args.userId);
  return true;
}
