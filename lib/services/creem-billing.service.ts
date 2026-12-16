import { createHmac, timingSafeEqual } from "crypto";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { creemProductInfo, getCreemWebhookSecret } from "@/lib/billing/creem-config";
import {
  applyTier,
  claimBillingEvent,
  finalizeBillingEvent,
  releaseBillingEvent,
  revokeSubscription,
} from "@/lib/services/billing-core.service";
import { logger } from "@/lib/logger";
import { emitProductEvent, productEventIdempotencyKey } from "@/lib/events/product";
import {
  grantLifetime,
  hasActiveLifetime,
  isLifetimeProduct,
  lifetimeKey,
  orderIdOf,
  orderIsPaid,
  orderProductIdOf,
  revokeLifetime,
} from "@/lib/services/creem-lifetime";
import { grantTrial, isTrialProduct, revokeTrial, trialKey } from "@/lib/services/creem-trial";

/**
 * Creem webhooks (https://docs.creem.io/code/webhooks). Signature: hex
 * HMAC-SHA256 of the raw body with the webhook secret, in `creem-signature`.
 * Creem retries non-2xx deliveries with the same event id, so every handler
 * is idempotent through the shared billing_events claim.
 */

type Admin = ReturnType<typeof createAdminSupabaseClient>;

export type CreemEvent = {
  eventId: string;
  eventType: string;
  createdAt: string | null;
  object: Record<string, unknown>;
  rawPayload: unknown;
};

export type CreemHandleResult =
  | { ok: true; skipped?: boolean }
  | { ok: false; reason: string; retryable?: boolean };

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function str(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

/** id of a field that is either an id string or an expanded object. */
function refId(value: unknown): string | undefined {
  return str(value) ?? str(asRecord(value)?.id);
}

function isoOrNull(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return new Date(value).toISOString();
  }
  const s = str(value);
  if (!s) return null;
  const ms = Date.parse(s);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

export function verifyCreemSignature(
  rawBody: string,
  signature: string | null,
  secret: string,
): boolean {
  const provided = signature?.trim().toLowerCase();
  if (!provided || !/^[0-9a-f]{64}$/.test(provided) || !secret) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  return timingSafeEqual(Buffer.from(provided, "hex"), Buffer.from(expected, "hex"));
}

export function verifyAndParseCreemWebhook(
  rawBody: string,
  signature: string | null,
): CreemEvent {
  const secret = getCreemWebhookSecret();
  if (!secret) throw new Error("webhook_not_configured");
  if (!verifyCreemSignature(rawBody, signature, secret)) {
    throw new Error("invalid_signature");
  }
  let payload: Record<string, unknown> | null;
  try {
    payload = asRecord(JSON.parse(rawBody));
  } catch {
    throw new Error("invalid_json");
  }
  const eventId = str(payload?.id);
  if (!payload || !eventId) throw new Error("missing_event_id");
  const object = asRecord(payload.object);
  if (!object) throw new Error("missing_data");
  return {
    eventId,
    eventType: str(payload.eventType) ?? "unknown",
    createdAt: isoOrNull(payload.created_at),
    object,
    rawPayload: payload,
  };
}

/** The subscription inside an event: the object itself or a nested one. */
function subscriptionOf(event: CreemEvent): Record<string, unknown> | null {
  if (str(event.object.object) === "subscription") return event.object;
  return asRecord(event.object.subscription);
}

function subscriptionIdOf(event: CreemEvent): string | undefined {
  if (str(event.object.object) === "subscription") return str(event.object.id);
  return refId(event.object.subscription);
}

function customerOf(event: CreemEvent): { id?: string; email?: string } {
  const sub = subscriptionOf(event);
  const raw = event.object.customer ?? sub?.customer;
  const record = asRecord(raw);
  return { id: refId(raw), email: str(record?.email) };
}

function metadataUserId(event: CreemEvent): string | undefined {
  const sub = subscriptionOf(event);
  const meta = asRecord(event.object.metadata) ?? asRecord(sub?.metadata);
  return str(meta?.user_id);
}

/**
 * Resolve the Kaify user (K-039):
 * 1. a subscription already mirrored stays with its user;
 * 2. otherwise the checkout metadata, written server-side from the signed-in
 *    buyer and covered by the webhook signature, when that profile exists;
 * 3. only then the customer map. A Creem customer is keyed by the email typed
 *    at checkout, so it can belong to a different Kaify account than the
 *    person who paid; letting it win gave the plan to the wrong account.
 */
async function resolveUserId(admin: Admin, event: CreemEvent): Promise<string | null> {
  const subscriptionId = subscriptionIdOf(event);
  if (subscriptionId) {
    const { data } = await admin
      .from("creem_subscriptions")
      .select("user_id")
      .eq("subscription_id", subscriptionId)
      .maybeSingle();
    if (data?.user_id) return data.user_id;
  }
  const orderId = orderIdOf(event.object);
  if (!subscriptionId && orderId) {
    for (const key of [lifetimeKey(orderId), trialKey(orderId)]) {
      const { data } = await admin
        .from("creem_subscriptions")
        .select("user_id")
        .eq("subscription_id", key)
        .maybeSingle();
      if (data?.user_id) return data.user_id;
    }
  }
  const fromMeta = metadataUserId(event);
  if (fromMeta) {
    const { data } = await admin.from("profiles").select("id").eq("id", fromMeta).maybeSingle();
    if (data?.id) return data.id;
  }
  const customerId = customerOf(event).id;
  if (customerId) {
    const { data } = await admin
      .from("creem_customers")
      .select("user_id")
      .eq("customer_id", customerId)
      .maybeSingle();
    if (data?.user_id) return data.user_id;
  }
  return null;
}

async function upsertCustomer(
  admin: Admin,
  customerId: string,
  email: string | undefined,
  userId: string | null,
): Promise<void> {
  const now = new Date().toISOString();
  const { data: existing, error: readError } = await admin
    .from("creem_customers")
    .select("customer_id, user_id, email")
    .eq("customer_id", customerId)
    .maybeSingle();
  if (readError) throw readError;

  if (existing) {
    // Never move an existing customer to a different user.
    const update: { updated_at: string; email?: string; user_id?: string } = { updated_at: now };
    if (email && email !== existing.email) update.email = email;
    if (!existing.user_id && userId) update.user_id = userId;
    const { error } = await admin.from("creem_customers").update(update).eq("customer_id", customerId);
    if (error) throw error;
    return;
  }

  if (userId) {
    // One customer row per user: a new Creem customer for the same user takes over.
    const { error: unlinkError } = await admin
      .from("creem_customers")
      .update({ user_id: null, updated_at: now })
      .eq("user_id", userId);
    if (unlinkError) throw unlinkError;
  }
  const { error } = await admin.from("creem_customers").insert({
    customer_id: customerId,
    email: email ?? "",
    user_id: userId,
    updated_at: now,
  });
  if (error) throw error;
}

/** True when this event is older than the last one applied to the subscription. */
async function isStale(admin: Admin, subscriptionId: string, event: CreemEvent): Promise<boolean> {
  if (!event.createdAt) return false;
  const { data } = await admin
    .from("creem_subscriptions")
    .select("last_event_at")
    .eq("subscription_id", subscriptionId)
    .maybeSingle();
  const last = Date.parse(String(data?.last_event_at ?? ""));
  return Number.isFinite(last) && Date.parse(event.createdAt) < last;
}

async function syncSubscription(
  admin: Admin,
  event: CreemEvent,
  sub: Record<string, unknown>,
  userId: string | null,
  statusOverride?: string,
): Promise<{ subscriptionId: string; status: string; productId: string; periodEnd: string | null } | null> {
  const subscriptionId = str(sub.id);
  const customer = customerOf(event);
  if (!subscriptionId || !customer.id) return null;
  await upsertCustomer(admin, customer.id, customer.email, userId);

  const productId = refId(sub.product) ?? "";
  const periodEnd = isoOrNull(sub.current_period_end_date);
  const { data: existing } = await admin
    .from("creem_subscriptions")
    .select("user_id, status")
    .eq("subscription_id", subscriptionId)
    .maybeSingle();
  const eventStatus = (statusOverride ?? str(sub.status) ?? "unknown").toLowerCase();
  const previous = String(existing?.status ?? "").toLowerCase();
  // K-037: after a full refund or a dispute, only a new payment (or the end of
  // the subscription) changes the state. Creem can keep the subscription
  // "active" after a refund, so a plain update would otherwise re-grant.
  const sticky =
    REVOKED_STATUSES.has(previous) &&
    !PAYMENT_EVENTS.has(event.eventType) &&
    !creemStatusEndsAccess(eventStatus);
  const status = sticky ? previous : eventStatus;
  const { error } = await admin.from("creem_subscriptions").upsert(
    {
      subscription_id: subscriptionId,
      customer_id: customer.id,
      user_id: userId ?? existing?.user_id ?? null,
      status,
      product_id: productId,
      current_period_end: periodEnd,
      canceled_at: isoOrNull(sub.canceled_at),
      last_event_id: event.eventId,
      last_event_at: event.createdAt,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "subscription_id" },
  );
  if (error) throw error;
  return { subscriptionId, status, productId, periodEnd };
}

/** Set by refund.created (full) / dispute.created; cleared only by a payment. */
const REVOKED_STATUSES = new Set(["refunded", "disputed"]);
const PAYMENT_EVENTS = new Set(["subscription.paid", "checkout.completed"]);

/** Statuses that keep paid access (scheduled_cancel runs until period end). */
export function creemStatusGrantsAccess(status: string): boolean {
  return status === "active" || status === "scheduled_cancel";
}

export function creemStatusEndsAccess(status: string): boolean {
  return status === "canceled" || status === "cancelled" || status === "expired" || status === "unpaid";
}

/** Full refund (refund amount covers the transaction) revokes; partial does not. */
export function creemRefundIsFull(refund: Record<string, unknown>): boolean {
  const transaction = asRecord(refund.transaction);
  const refunded = Number(refund.refund_amount ?? transaction?.refunded_amount);
  const total = Number(transaction?.amount_paid ?? transaction?.amount);
  if (!Number.isFinite(refunded) || refunded <= 0) return false;
  if (!Number.isFinite(total) || total <= 0) return true;
  return refunded >= total;
}

async function provision(
  admin: Admin,
  userId: string,
  productId: string,
  periodEnd: string | null,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  // Lifetime Premium outranks any subscription and never expires.
  if (await hasActiveLifetime(admin, userId)) {
    await applyTier(userId, "premium_max", "yearly", null);
    return { ok: true };
  }
  const info = creemProductInfo(productId);
  if (!info) return { ok: false, reason: "unknown_product" };
  await applyTier(userId, info.tier, info.cycle, periodEnd);
  return { ok: true };
}

const SUBSCRIPTION_STATE_EVENTS = new Set([
  "subscription.active",
  "subscription.paid",
  "subscription.update",
  "subscription.trialing",
  "subscription.scheduled_cancel",
  "subscription.past_due",
  "subscription.paused",
  "subscription.unpaid",
  "subscription.canceled",
  "subscription.expired",
]);

export async function handleCreemEvent(event: CreemEvent): Promise<CreemHandleResult> {
  const admin = createAdminSupabaseClient();
  const { eventId, eventType } = event;
  const userId = await resolveUserId(admin, event);
  const subscriptionId = subscriptionIdOf(event);

  const claim = await claimBillingEvent(admin, eventId, `creem:${eventType}`, userId, event.rawPayload, {
    subscriptionId: subscriptionId ?? null,
  });
  if (claim === "already_done") return { ok: true, skipped: true };
  if (claim === "retry") return { ok: false, reason: "claim_in_progress", retryable: true };

  const failRetryable = async (reason: string): Promise<CreemHandleResult> => {
    await releaseBillingEvent(admin, eventId);
    return { ok: false, reason, retryable: true };
  };

  try {
    const sub = subscriptionOf(event);

    if (eventType === "checkout.completed" || SUBSCRIPTION_STATE_EVENTS.has(eventType)) {
      if (!sub) {
        // One-time order or a checkout without an expanded subscription:
        // link the customer; the subscription.* event carries the state.
        const customer = customerOf(event);
        if (customer.id) await upsertCustomer(admin, customer.id, customer.email, userId);
        const orderId = orderIdOf(event.object);
        const productId = orderProductIdOf(event.object);
        if (eventType === "checkout.completed" && orderId && isLifetimeProduct(productId) && orderIsPaid(event.object)) {
          if (!userId) return failRetryable("user_not_found");
          if (!customer.id) return failRetryable("customer_missing");
          await grantLifetime(admin, {
            userId,
            orderId,
            customerId: customer.id,
            productId: productId ?? "",
            eventId,
            createdAt: event.createdAt,
          });
        } else if (eventType === "checkout.completed" && orderId && isTrialProduct(productId) && orderIsPaid(event.object)) {
          if (!userId) return failRetryable("user_not_found");
          if (!customer.id) return failRetryable("customer_missing");
          await grantTrial(admin, {
            userId,
            orderId,
            customerId: customer.id,
            productId: productId ?? "",
            eventId,
            createdAt: event.createdAt,
          });
        }
      } else if (subscriptionId && (await isStale(admin, subscriptionId, event))) {
        logger.info("billing.creem_stale_event_ignored", { eventId, eventType, subscriptionId });
      } else {
        const synced = await syncSubscription(admin, event, sub, userId);
        if (synced) {
          if (!userId) return failRetryable("user_not_found");
          if (creemStatusGrantsAccess(synced.status)) {
            const result = await provision(admin, userId, synced.productId, synced.periodEnd);
            if (!result.ok) return failRetryable(result.reason);
          } else if (creemStatusEndsAccess(synced.status)) {
            await revokeSubscription(userId);
          }
          // past_due / paused / trialing: mirror only (the paid trial is a one-time order, creem-trial.ts).
        }
      }
    } else if (eventType === "refund.created" || eventType === "dispute.created") {
      const revoke = eventType === "dispute.created" || creemRefundIsFull(event.object);
      const refundedOrder = subscriptionId ? undefined : orderIdOf(event.object);
      // No user means the order is not a lifetime order we granted.
      if (revoke && refundedOrder && userId) {
        const orderRevoke = {
          userId,
          orderId: refundedOrder,
          status: eventType === "dispute.created" ? ("disputed" as const) : ("refunded" as const),
          eventId,
          createdAt: event.createdAt,
        };
        if (!(await revokeLifetime(admin, orderRevoke))) await revokeTrial(admin, orderRevoke);
      } else if (revoke && subscriptionId) {
        if (!userId) return failRetryable("user_not_found");
        const { error } = await admin
          .from("creem_subscriptions")
          .update({
            status: eventType === "dispute.created" ? "disputed" : "refunded",
            last_event_id: eventId,
            last_event_at: event.createdAt,
            updated_at: new Date().toISOString(),
          })
          .eq("subscription_id", subscriptionId);
        if (error) throw error;
        await revokeSubscription(userId);
      }
    }

    await finalizeBillingEvent(admin, eventId);

    if (userId) {
      const name =
        eventType === "checkout.completed"
          ? "billing.checkout_completed"
          : eventType === "subscription.active"
            ? "billing.subscription_activated"
            : eventType === "subscription.paid"
              ? "billing.renewal_succeeded"
              : eventType === "subscription.canceled" || eventType === "subscription.expired"
                ? "billing.cancel_completed"
                : eventType === "refund.created"
                  ? "billing.refund_applied"
                  : eventType === "dispute.created"
                    ? "billing.dispute_updated"
                    : eventType === "subscription.past_due" || eventType === "subscription.unpaid"
                      ? "billing.renewal_failed"
                      : null;
      if (name) {
        emitProductEvent({
          name,
          userId,
          properties: { plan: "unknown", state: eventType.slice(0, 40) },
          idempotencyKey: productEventIdempotencyKey([name, eventId]),
        });
      }
    }
    return { ok: true };
  } catch (error) {
    await releaseBillingEvent(admin, eventId);
    throw error;
  }
}
