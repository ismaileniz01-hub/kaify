import { createHmac, timingSafeEqual } from "crypto";
import { EventName } from "@paddle/paddle-node-sdk";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import {
  buildPaddlePriceTierMap,
  buildPaddlePriceCycleMap,
  isSupporterPriceId,
} from "@/lib/billing/paddle-config";
import {
  getPaddleServerClient,
  getPaddleWebhookSecret,
  isPaddleServerConfigured,
} from "@/lib/billing/paddle-server";
import {
  subscriptionGrantsAccess,
  subscriptionIsCanceled,
} from "@/lib/billing/subscription-access";
import { writeProfileWithLegacyMirror } from "@/lib/services/profile-legacy-write";
import type { SubscriptionTier } from "@/lib/types/database.types";
import { parsePaddleExpiresAt } from "@/lib/billing/paddle-period";
import { logger } from "@/lib/logger";
import { minimizeBillingPayload } from "@/lib/privacy/billing-payload";
import { emitProductEvent, hashReferralCampaignId, productEventIdempotencyKey } from "@/lib/events/product";
import {
  billingEventTypeRank,
  isBillingEventNewer,
} from "@/lib/billing/event-order";

type BillingCycle = "monthly" | "yearly";

export type PaddleWebhookPayload = {
  event_id: string;
  event_type: string;
  occurred_at?: string;
  data?: Record<string, unknown>;
};

type NormalizedEvent = {
  eventId: string;
  eventType: string;
  data: Record<string, unknown>;
  rawPayload: unknown;
  occurredAt?: string | null;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;
}

function pickString(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return undefined;
}

export type AdjustmentEntitlementAction = "preserve" | "revoke" | "restore";

export function classifyAdjustmentEntitlementAction(
  data: Record<string, unknown>,
): AdjustmentEntitlementAction {
  const action = (pickString(data.action) ?? "").toLowerCase();
  const adjustmentType = (
    pickString(data.type, data.adjustment_type) ?? ""
  ).toLowerCase();
  const status = (pickString(data.status) ?? "").toLowerCase();
  const final = status === "approved" || status === "completed";
  const rejected =
    status === "rejected" ||
    status === "reversed" ||
    status === "canceled" ||
    status === "cancelled";

  if (action === "chargeback_reverse" && final) return "restore";
  if (
    !rejected &&
    (action === "chargeback" ||
      action === "chargeback_warning" ||
      action === "dispute")
  ) {
    return "revoke";
  }
  if (action === "refund" && adjustmentType === "full" && final) {
    return "revoke";
  }
  return "preserve";
}

export function classifyDisputeEntitlementAction(
  data: Record<string, unknown>,
): AdjustmentEntitlementAction {
  const status = (pickString(data.status) ?? "").toLowerCase();
  const outcome = (pickString(data.outcome) ?? "").toLowerCase();
  if (outcome === "won" || status === "won") return "restore";
  if (
    outcome === "lost" ||
    status === "lost" ||
    (status === "closed" && outcome !== "won")
  ) {
    return "revoke";
  }
  return "preserve";
}

function extractCustomUserId(custom: unknown): string | null {
  const record = asRecord(custom);
  if (!record) return null;
  return pickString(record.user_id, record.userId) ?? null;
}

function entityToRecord(entity: unknown): Record<string, unknown> {
  if (!entity || typeof entity !== "object") return {};
  // Prefer JSON round-trip so SDK class instances (camelCase getters) flatten.
  try {
    const json = JSON.parse(JSON.stringify(entity)) as unknown;
    const record = asRecord(json);
    if (record && Object.keys(record).length > 0) return record;
  } catch {
    // fall through
  }
  const source = entity as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(source)) {
    out[key] = source[key];
  }
  return out;
}

/** Verifies Paddle Billing webhook signature (`Paddle-Signature` header). */
export function verifyPaddleSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string,
): boolean {
  if (!signatureHeader?.trim()) return false;

  const parts = Object.fromEntries(
    signatureHeader.split(";").map((part) => {
      const eq = part.indexOf("=");
      if (eq === -1) return [part, ""];
      return [part.slice(0, eq), part.slice(eq + 1)];
    }),
  );

  const ts = parts.ts;
  const h1 = parts.h1;
  if (!ts || !h1) return false;

  const ageMs = Date.now() - Number(ts) * 1000;
  if (!Number.isFinite(ageMs) || ageMs > 5 * 60 * 1000 || ageMs < -60_000) {
    return false;
  }

  const expected = createHmac("sha256", secret)
    .update(`${ts}:${rawBody}`)
    .digest("hex");

  try {
    const a = Buffer.from(h1, "hex");
    const b = Buffer.from(expected, "hex");
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/**
 * Prefer SDK `webhooks.unmarshal` (raw body). Falls back to HMAC when the API
 * key is missing so existing webhook secret-only setups keep working.
 */
export async function verifyAndParsePaddleWebhook(
  rawBody: string,
  signatureHeader: string | null,
): Promise<NormalizedEvent> {
  const secret = getPaddleWebhookSecret();
  if (!secret) {
    throw new Error("webhook_not_configured");
  }
  if (!signatureHeader?.trim()) {
    throw new Error("invalid_signature");
  }

  if (isPaddleServerConfigured()) {
    try {
      const paddle = getPaddleServerClient();
      const event = await paddle.webhooks.unmarshal(
        rawBody,
        secret,
        signatureHeader,
      );
      return {
        eventId: event.eventId,
        eventType: String(event.eventType),
        data: entityToRecord(event.data),
        occurredAt: event.occurredAt ?? null,
        rawPayload: {
          event_id: event.eventId,
          event_type: event.eventType,
          occurred_at: event.occurredAt,
          data: event.data,
        },
      };
    } catch {
      throw new Error("invalid_signature");
    }
  }

  if (!verifyPaddleSignature(rawBody, signatureHeader, secret)) {
    throw new Error("invalid_signature");
  }

  let payload: PaddleWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as PaddleWebhookPayload;
  } catch {
    throw new Error("invalid_json");
  }

  const eventId = payload.event_id?.trim();
  if (!eventId) throw new Error("missing_event_id");
  if (!payload.data) throw new Error("missing_data");

  return {
    eventId,
    eventType: payload.event_type ?? "unknown",
    data: asRecord(payload.data) ?? {},
    occurredAt: payload.occurred_at ?? null,
    rawPayload: payload,
  };
}

async function resolveUserId(
  admin: ReturnType<typeof createAdminSupabaseClient>,
  data: Record<string, unknown>,
): Promise<string | null> {
  const customerId = pickString(data.customerId, data.customer_id);
  const subscriptionId = pickString(
    data.subscriptionId,
    data.subscription_id,
  );
  const fromCustom =
    extractCustomUserId(data.customData) ??
    extractCustomUserId(data.custom_data);

  // Prefer the durable customer→user map over client-supplied customData.
  if (customerId) {
    const { data: row } = await admin
      .from("paddle_customers")
      .select("user_id")
      .eq("customer_id", customerId)
      .maybeSingle();

    if (typeof row?.user_id === "string" && row.user_id) {
      return row.user_id;
    }
  }

  if (subscriptionId) {
    const { data: row } = await admin
      .from("paddle_subscriptions")
      .select("user_id")
      .eq("subscription_id", subscriptionId)
      .maybeSingle();
    if (typeof row?.user_id === "string" && row.user_id) {
      return row.user_id;
    }
  }

  // First-time link only: accept customData when the profile exists.
  if (fromCustom) {
    const { data: profile } = await admin
      .from("profiles")
      .select("id")
      .eq("id", fromCustom)
      .maybeSingle();
    if (profile?.id) return profile.id;
  }

  return null;
}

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

  // Plan change: Paddle cancels the old sub after the new one is active.
  // Never wipe access while another granting subscription remains.
  const { data: activeRows, error: activeError } = await admin
    .from("paddle_subscriptions")
    .select("subscription_id")
    .eq("user_id", userId)
    .in("status", ["active"])
    .limit(1);

  if (activeError) {
    logger.error("[billing] revoke active-sub check failed", {
      userId,
      error: activeError.message,
    });
    throw activeError;
  }

  if (activeRows && activeRows.length > 0) {
    logger.info("[billing] skip revoke; other active subscription exists", {
      userId,
      keep: activeRows[0]?.subscription_id,
    });
    return;
  }

  // Provider switch: a live Creem subscription keeps access when an old Paddle
  // one ends, and vice versa. scheduled_cancel still runs until period end.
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
  const { error } = await writeProfileWithLegacyMirror(
    { tier: null, tier_expires_at: null, tier_started_at: null },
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

/** Drop an unfinished claim so Paddle can replay the event. */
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

function billingCycleFromData(data: Record<string, unknown>): BillingCycle {
  const priceId = priceIdFromData(data);
  if (priceId) {
    const fromMap = buildPaddlePriceCycleMap()[priceId];
    if (fromMap) return fromMap;
  }

  const items = Array.isArray(data.items) ? data.items : [];
  const first = asRecord(items[0]);
  const price = asRecord(first?.price);
  const nestedCycle =
    asRecord(price?.billingCycle) ??
    asRecord(price?.billing_cycle) ??
    asRecord(data.billingCycle) ??
    asRecord(data.billing_cycle);
  const interval = pickString(nestedCycle?.interval)?.toLowerCase();
  if (interval === "year" || interval === "yearly") return "yearly";
  return "monthly";
}

/** Prefer Paddle period end; fall back to next_billed_at. Returns ISO or null. */
function expiresAtFromData(data: Record<string, unknown>): string | null {
  return parsePaddleExpiresAt(data);
}

function priceIdFromData(data: Record<string, unknown>): string | undefined {
  const items = Array.isArray(data.items) ? data.items : [];
  const first = asRecord(items[0]);
  const price = first ? asRecord(first.price) : null;
  const details = asRecord(data.details);
  const lineItems = Array.isArray(details?.lineItems)
    ? details.lineItems
    : Array.isArray(details?.line_items)
      ? details.line_items
      : [];
  const line = asRecord(lineItems[0]);
  const linePrice = line ? asRecord(line.price) : null;
  return pickString(
    price?.id,
    first?.priceId,
    first?.price_id,
    price?.priceId,
    price?.price_id,
    linePrice?.id,
    line?.priceId,
    line?.price_id,
    data.priceId,
    data.price_id,
  );
}

function productIdFromData(data: Record<string, unknown>): string {
  const items = Array.isArray(data.items) ? data.items : [];
  const first = asRecord(items[0]);
  if (!first) return "";
  const price = asRecord(first.price);
  const product = asRecord(first.product);
  return (
    pickString(price?.productId, price?.product_id, product?.id) ?? ""
  );
}

function scheduledChangeFromData(data: Record<string, unknown>): {
  action: string | null;
  at: string | null;
} {
  const change =
    asRecord(data.scheduledChange) ?? asRecord(data.scheduled_change);
  if (!change) return { action: null, at: null };
  return {
    action: pickString(change.action) ?? null,
    at: pickString(change.effectiveAt, change.effective_at) ?? null,
  };
}

async function upsertPaddleCustomer(
  admin: ReturnType<typeof createAdminSupabaseClient>,
  customerId: string,
  email: string,
  userId: string | null,
): Promise<void> {
  const now = new Date().toISOString();

  const { data: byCustomer } = await admin
    .from("paddle_customers")
    .select("customer_id, user_id, email")
    .eq("customer_id", customerId)
    .maybeSingle();

  if (byCustomer) {
    // Never overwrite an existing user_id with a different client-supplied one.
    const linkedUserId =
      byCustomer.user_id && userId && byCustomer.user_id !== userId
        ? byCustomer.user_id
        : (byCustomer.user_id ?? userId);
    const { error } = await admin
      .from("paddle_customers")
      .update({
        email: email || byCustomer.email,
        user_id: linkedUserId,
        updated_at: now,
      })
      .eq("customer_id", customerId);
    if (error) throw error;
    return;
  }

  if (userId) {
    const { data: byUser } = await admin
      .from("paddle_customers")
      .select("customer_id")
      .eq("user_id", userId)
      .maybeSingle();

    if (byUser && byUser.customer_id !== customerId) {
      // Same Kaify Ai user, new Paddle customer (re-checkout) — rebind.
      const { error } = await admin
        .from("paddle_customers")
        .update({
          customer_id: customerId,
          email,
          updated_at: now,
        })
        .eq("user_id", userId);
      if (error) throw error;
      return;
    }
  }

  const { error } = await admin.from("paddle_customers").insert({
    customer_id: customerId,
    email,
    user_id: userId,
    updated_at: now,
  });
  if (error) throw error;
}

async function upsertPaddleSubscription(
  admin: ReturnType<typeof createAdminSupabaseClient>,
  input: {
    subscriptionId: string;
    customerId: string;
    userId: string | null;
    status: string;
    priceId: string;
    productId: string;
    scheduledChangeAction: string | null;
    scheduledChangeAt: string | null;
    lastEventOccurredAt?: string | null;
    lastEventId?: string | null;
    lastEventRank?: number | null;
  },
): Promise<void> {
  const { data: existing } = await admin
    .from("paddle_subscriptions")
    .select("user_id")
    .eq("subscription_id", input.subscriptionId)
    .maybeSingle();

  const { error } = await admin.from("paddle_subscriptions").upsert(
    {
      subscription_id: input.subscriptionId,
      customer_id: input.customerId,
      user_id: input.userId ?? existing?.user_id ?? null,
      status: input.status,
      price_id: input.priceId,
      product_id: input.productId,
      scheduled_change_action: input.scheduledChangeAction,
      scheduled_change_at: input.scheduledChangeAt,
      last_event_occurred_at: input.lastEventOccurredAt ?? null,
      last_event_id: input.lastEventId ?? null,
      last_event_rank: input.lastEventRank ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "subscription_id" },
  );
  if (error) throw error;
}

async function ensureCustomerStub(
  admin: ReturnType<typeof createAdminSupabaseClient>,
  customerId: string,
  userId: string | null,
  email?: string,
): Promise<void> {
  const { data: existing } = await admin
    .from("paddle_customers")
    .select("customer_id, user_id, email")
    .eq("customer_id", customerId)
    .maybeSingle();

  if (existing) {
    if (userId && !existing.user_id) {
      await admin
        .from("paddle_customers")
        .update({
          user_id: userId,
          updated_at: new Date().toISOString(),
        })
        .eq("customer_id", customerId);
    }
    return;
  }

  await upsertPaddleCustomer(
    admin,
    customerId,
    email ?? `${customerId}@paddle.local`,
    userId,
  );
}

async function syncSubscriptionMirror(
  admin: ReturnType<typeof createAdminSupabaseClient>,
  data: Record<string, unknown>,
  userId: string | null,
  eventMeta?: { eventId: string; eventType: string; occurredAt?: string | null },
): Promise<void> {
  const subscriptionId = pickString(data.id);
  const customerId = pickString(data.customerId, data.customer_id);
  const status = pickString(data.status) ?? "unknown";
  const priceId = priceIdFromData(data) ?? "";
  if (!subscriptionId || !customerId) return;

  await ensureCustomerStub(admin, customerId, userId);
  const scheduled = scheduledChangeFromData(data);
  await upsertPaddleSubscription(admin, {
    subscriptionId,
    customerId,
    userId,
    status,
    priceId,
    productId: productIdFromData(data),
    scheduledChangeAction: scheduled.action,
    scheduledChangeAt: scheduled.at,
    lastEventOccurredAt: eventMeta?.occurredAt ?? null,
    lastEventId: eventMeta?.eventId ?? null,
    lastEventRank: eventMeta ? billingEventTypeRank(eventMeta.eventType) : null,
  });
}

function subscriptionEventTypes(): Set<string> {
  return new Set([
    EventName.SubscriptionCreated,
    EventName.SubscriptionUpdated,
    EventName.SubscriptionActivated,
    EventName.SubscriptionResumed,
    EventName.SubscriptionTrialing,
    EventName.SubscriptionCanceled,
    EventName.SubscriptionPastDue,
    EventName.SubscriptionPaused,
    "subscription.created",
    "subscription.updated",
    "subscription.activated",
    "subscription.resumed",
    "subscription.trialing",
    "subscription.canceled",
    "subscription.cancelled",
    "subscription.past_due",
    "subscription.paused",
    EventName.TransactionCompleted,
    "transaction.completed",
  ]);
}

async function isStaleSubscriptionEvent(
  admin: ReturnType<typeof createAdminSupabaseClient>,
  subscriptionId: string | undefined,
  incoming: { eventId: string; eventType: string; occurredAt?: string | null },
): Promise<boolean> {
  if (!subscriptionId) return false;
  const { data: existing } = await admin
    .from("paddle_subscriptions")
    .select("last_event_occurred_at, last_event_id, last_event_rank")
    .eq("subscription_id", subscriptionId)
    .maybeSingle();

  if (!existing?.last_event_id) return false;

  const lastType =
    existing.last_event_rank === 3
      ? "subscription.canceled"
      : existing.last_event_rank === 1
        ? "subscription.created"
        : "subscription.updated";

  const newer = isBillingEventNewer(incoming, {
    eventId: existing.last_event_id,
    eventType: lastType,
    occurredAt: existing.last_event_occurred_at,
  });
  return !newer;
}

async function handleCustomerEvent(
  admin: ReturnType<typeof createAdminSupabaseClient>,
  data: Record<string, unknown>,
): Promise<string | null> {
  const customerId = pickString(data.id);
  const email = pickString(data.email);
  if (!customerId || !email) return null;
  const userId = extractCustomUserId(data.customData) ??
    extractCustomUserId(data.custom_data);
  await upsertPaddleCustomer(admin, customerId, email, userId);
  return userId;
}

async function provisionFromPrice(
  userId: string,
  data: Record<string, unknown>,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const priceMap = buildPaddlePriceTierMap();
  const priceId = priceIdFromData(data);
  const tier = priceId ? priceMap[priceId] : undefined;
  if (!tier) return { ok: false, reason: "unknown_price" };
  await applyTier(
    userId,
    tier,
    billingCycleFromData(data),
    expiresAtFromData(data),
  );
  return { ok: true };
}

function transactionTotalsFromData(data: Record<string, unknown>): {
  amountMinor: number | null;
  currencyCode: string | null;
} {
  const details = asRecord(data.details);
  const totals = details ? asRecord(details.totals) : null;
  const raw = pickString(totals?.grandTotal, totals?.grand_total, totals?.total);
  const parsed = raw ? Number.parseInt(raw, 10) : Number.NaN;
  return {
    amountMinor: Number.isFinite(parsed) ? parsed : null,
    currencyCode:
      pickString(data.currencyCode, data.currency_code, totals?.currencyCode, totals?.currency_code) ??
      null,
  };
}

/** Records a one-time supporter pack purchase. Idempotent on transaction id. */
async function recordSupporterPurchase(
  admin: ReturnType<typeof createAdminSupabaseClient>,
  userId: string | null,
  data: Record<string, unknown>,
  priceId: string,
): Promise<void> {
  const transactionId = pickString(data.id);
  if (!transactionId) throw new Error("supporter_missing_transaction_id");
  const { amountMinor, currencyCode } = transactionTotalsFromData(data);
  const { error } = await admin.from("supporter_purchases").upsert(
    {
      transaction_id: transactionId,
      user_id: userId,
      customer_id: pickString(data.customerId, data.customer_id) ?? null,
      price_id: priceId,
      amount_minor: amountMinor,
      currency_code: currencyCode,
      status: "completed",
      updated_at: new Date().toISOString(),
    },
    { onConflict: "transaction_id", ignoreDuplicates: true },
  );
  if (error) throw error;
  logger.info("billing.supporter_pack_purchased", { userId, transactionId });
}

/**
 * Refund/dispute on a supporter transaction: update that record only and never
 * touch the buyer's subscription. Returns false when the transaction is not a
 * supporter purchase (caller falls through to subscription handling).
 */
async function applySupporterAdjustment(
  admin: ReturnType<typeof createAdminSupabaseClient>,
  data: Record<string, unknown>,
  action: AdjustmentEntitlementAction,
): Promise<boolean> {
  const transactionId = pickString(data.transactionId, data.transaction_id);
  if (!transactionId) return false;
  const { data: row, error } = await admin
    .from("supporter_purchases")
    .select("transaction_id, status")
    .eq("transaction_id", transactionId)
    .maybeSingle();
  if (error) throw error;
  if (!row) return false;

  const isDispute = pickString(data.action)?.toLowerCase() !== "refund";
  const nextStatus =
    action === "restore" ? "completed" : action === "revoke" ? (isDispute ? "disputed" : "refunded") : null;
  if (nextStatus && nextStatus !== row.status) {
    const { error: updateError } = await admin
      .from("supporter_purchases")
      .update({ status: nextStatus, updated_at: new Date().toISOString() })
      .eq("transaction_id", transactionId);
    if (updateError) throw updateError;
  }
  return true;
}

async function restoreAfterChargebackReversal(
  admin: ReturnType<typeof createAdminSupabaseClient>,
  userId: string,
  data: Record<string, unknown>,
  eventMeta: { eventId: string; eventType: string; occurredAt?: string | null },
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const subscriptionId = pickString(
    data.subscriptionId,
    data.subscription_id,
  );
  if (!subscriptionId || !isPaddleServerConfigured()) {
    return { ok: false, reason: "subscription_refresh_required" };
  }

  const subscription = await getPaddleServerClient().subscriptions.get(
    subscriptionId,
  );
  const subscriptionData = entityToRecord(subscription);
  await syncSubscriptionMirror(admin, subscriptionData, userId, eventMeta);
  if (!subscriptionGrantsAccess(pickString(subscriptionData.status))) {
    return { ok: true };
  }
  return provisionFromPrice(userId, subscriptionData);
}

/**
 * Processes a verified Paddle Billing webhook. Idempotent via provider_event_id.
 */
export async function handlePaddleWebhook(
  eventId: string,
  payload: PaddleWebhookPayload,
): Promise<{ ok: true; skipped?: boolean } | { ok: false; reason: string }> {
  return handleNormalizedPaddleEvent({
    eventId,
    eventType: payload.event_type ?? "unknown",
    data: asRecord(payload.data) ?? {},
    occurredAt: payload.occurred_at ?? null,
    rawPayload: payload,
  });
}

export async function handleNormalizedPaddleEvent(
  event: NormalizedEvent,
): Promise<
  | { ok: true; skipped?: boolean }
  | { ok: false; reason: string; retryable?: boolean }
> {
  const admin = createAdminSupabaseClient();
  const { eventId, eventType, data, rawPayload, occurredAt } = event;

  if (!data || Object.keys(data).length === 0) {
    return { ok: false, reason: "missing_data" };
  }

  let userId = await resolveUserId(admin, data);
  const subscriptionId = pickString(
    data.id,
    data.subscriptionId,
    data.subscription_id,
  );
  const customerEmail = pickString(data.email);

  const claim = await claimBillingEvent(
    admin,
    eventId,
    eventType,
    userId,
    rawPayload,
    { subscriptionId, customerEmail },
  );
  if (claim === "already_done") {
    return { ok: true, skipped: true };
  }
  // Another worker holds an unfinished claim — ask Paddle to retry later.
  // Re-running the switch here races and can double-provision.
  if (claim === "retry") {
    return { ok: false, reason: "claim_in_progress", retryable: true };
  }

  const failRetryable = async (reason: string) => {
    await releaseBillingEvent(admin, eventId);
    return { ok: false as const, reason, retryable: true };
  };

  try {
    if (subscriptionEventTypes().has(eventType)) {
      const stale = await isStaleSubscriptionEvent(admin, subscriptionId, {
        eventId,
        eventType,
        occurredAt,
      });
      if (stale) {
        logger.info("billing.stale_event_ignored", {
          eventId,
          eventType,
          subscriptionId,
          occurredAt: occurredAt ?? null,
        });
        await finalizeBillingEvent(admin, eventId);
        return { ok: true, skipped: true };
      }
    }

    const eventMeta = { eventId, eventType, occurredAt };

    switch (eventType) {
      case EventName.CustomerCreated:
      case EventName.CustomerUpdated:
      case "customer.created":
      case "customer.updated": {
        userId = (await handleCustomerEvent(admin, data)) ?? userId;
        break;
      }

      case EventName.SubscriptionCreated:
      case EventName.SubscriptionUpdated:
      case EventName.SubscriptionActivated:
      case EventName.SubscriptionResumed:
      case EventName.SubscriptionTrialing:
      case "subscription.created":
      case "subscription.updated":
      case "subscription.activated":
      case "subscription.resumed":
      case "subscription.trialing": {
        await syncSubscriptionMirror(admin, data, userId, eventMeta);
        if (!userId) return failRetryable("user_not_found");
        const status = pickString(data.status) ?? "";
        if (subscriptionGrantsAccess(status)) {
          const result = await provisionFromPrice(userId, data);
          if (!result.ok) {
            return failRetryable(result.reason);
          }
        } else if (subscriptionIsCanceled(status)) {
          await revokeSubscription(userId);
        }
        break;
      }

      case EventName.SubscriptionCanceled:
      case "subscription.canceled":
      case "subscription.cancelled": {
        await syncSubscriptionMirror(admin, data, userId, eventMeta);
        if (!userId) return failRetryable("user_not_found");
        await revokeSubscription(userId);
        break;
      }

      case EventName.SubscriptionPastDue:
      case EventName.SubscriptionPaused:
      case "subscription.past_due":
      case "subscription.paused": {
        await syncSubscriptionMirror(admin, data, userId, eventMeta);
        break;
      }

      case EventName.TransactionCompleted:
      case "transaction.completed": {
        const customerId = pickString(data.customerId, data.customer_id);
        if (customerId) {
          await ensureCustomerStub(admin, customerId, userId, customerEmail);
        }
        const txnPriceId = priceIdFromData(data);
        if (isSupporterPriceId(txnPriceId)) {
          // One-time pack (guest checkout allowed): record it, never map it to
          // a subscription tier. userId is null for buyers without an account.
          await recordSupporterPurchase(admin, userId, data, txnPriceId!);
          break;
        }
        if (!userId) return failRetryable("user_not_found");
        const result = await provisionFromPrice(userId, data);
        if (!result.ok) {
          return failRetryable(result.reason);
        }
        break;
      }

      case "adjustment.created":
      case "adjustment.updated": {
        const entitlementAction =
          classifyAdjustmentEntitlementAction(data);
        if (await applySupporterAdjustment(admin, data, entitlementAction)) {
          break;
        }
        if (!userId) return failRetryable("user_not_found");
        if (entitlementAction === "restore") {
          const restored = await restoreAfterChargebackReversal(
            admin,
            userId,
            data,
            eventMeta,
          );
          if (!restored.ok) return failRetryable(restored.reason);
        } else if (entitlementAction === "revoke") {
          await revokeSubscription(userId);
        }
        // A partial refund changes the ledger but does not revoke the paid term.
        break;
      }

      case "dispute.created":
      case "dispute.updated": {
        const disputeAction = classifyDisputeEntitlementAction(data);
        if (await applySupporterAdjustment(admin, data, disputeAction)) {
          break;
        }
        if (!userId) return failRetryable("user_not_found");
        if (disputeAction === "restore") {
          const restored = await restoreAfterChargebackReversal(
            admin,
            userId,
            data,
            eventMeta,
          );
          if (!restored.ok) return failRetryable(restored.reason);
        } else if (disputeAction === "revoke") {
          await revokeSubscription(userId);
        }
        break;
      }

      default:
        break;
    }

    await finalizeBillingEvent(admin, eventId);
    if (userId) {
      const billingNames: Array<
        | "billing.subscription_activated"
        | "billing.checkout_completed"
        | "billing.cancel_completed"
        | "billing.refund_applied"
        | "billing.dispute_updated"
        | "billing.renewal_failed"
        | "billing.renewal_succeeded"
      > = [];
      if (eventType.includes("activated")) billingNames.push("billing.subscription_activated");
      if (eventType.includes("transaction.completed")) {
        billingNames.push("billing.checkout_completed");
      }
      if (eventType.includes("canceled") || eventType.includes("cancelled")) {
        billingNames.push("billing.cancel_completed");
      }
      if (eventType.includes("adjustment")) billingNames.push("billing.refund_applied");
      if (eventType.includes("dispute")) billingNames.push("billing.dispute_updated");
      if (eventType.includes("past_due") || eventType.includes("payment_failed")) {
        billingNames.push("billing.renewal_failed");
      }
      if (eventType.includes("subscription.updated") && !eventType.includes("canceled")) {
        billingNames.push("billing.renewal_succeeded");
      }
      for (const billingName of billingNames) {
        emitProductEvent({
          name: billingName,
          userId,
          properties: { plan: "unknown", state: eventType.slice(0, 40) },
          idempotencyKey: productEventIdempotencyKey([billingName, eventId]),
        });
      }
      if (billingNames.includes("billing.subscription_activated")) {
        const { data: referred } = await admin
          .from("profiles")
          .select("referred_by_code")
          .eq("id", userId)
          .maybeSingle();
        if (referred?.referred_by_code) {
          emitProductEvent({
            name: "referral.paid",
            userId,
            properties: {
              campaign_id: hashReferralCampaignId(referred.referred_by_code),
            },
            idempotencyKey: productEventIdempotencyKey(["referral.paid", userId]),
          });
        }
      }
    }
    return { ok: true };
  } catch (error) {
    await releaseBillingEvent(admin, eventId);
    throw error;
  }
}
