import { getCreemApiBase, getCreemApiKey } from "@/lib/billing/creem-config";

/**
 * Minimal Creem REST client (https://docs.creem.io/api-reference). Server-only:
 * it sends the secret API key. Every call has a timeout so a slow provider
 * cannot hold a request or a webhook past Creem's 15 s delivery window.
 */

const TIMEOUT_MS = 10_000;

export class CreemApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "CreemApiError";
  }
}

async function creemFetch<T>(
  path: string,
  init: { method: "GET" | "POST"; body?: unknown },
): Promise<T> {
  const apiKey = getCreemApiKey();
  if (!apiKey) throw new CreemApiError(503, "creem_not_configured");

  const response = await fetch(`${getCreemApiBase()}${path}`, {
    method: init.method,
    headers: {
      "x-api-key": apiKey,
      "content-type": "application/json",
      accept: "application/json",
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });

  const text = await response.text();
  if (!response.ok) {
    // Never echo the provider body to clients; keep a short code for logs.
    throw new CreemApiError(response.status, `creem_http_${response.status}`);
  }
  try {
    return (text ? JSON.parse(text) : {}) as T;
  } catch {
    throw new CreemApiError(502, "creem_invalid_json");
  }
}

export type CreemCheckoutRequest = {
  product_id: string;
  request_id?: string;
  success_url?: string;
  customer?: { email?: string; id?: string };
  discount_code?: string;
  metadata?: Record<string, string>;
};

export type CreemCheckout = { id: string; checkout_url?: string };

export function createCreemCheckout(body: CreemCheckoutRequest): Promise<CreemCheckout> {
  return creemFetch<CreemCheckout>("/checkouts", { method: "POST", body });
}

export function getCreemSubscription(subscriptionId: string): Promise<Record<string, unknown>> {
  return creemFetch(`/subscriptions/${encodeURIComponent(subscriptionId)}`, { method: "GET" });
}

export function cancelCreemSubscription(
  subscriptionId: string,
  mode: "immediate" | "scheduled",
): Promise<Record<string, unknown>> {
  return creemFetch(`/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`, {
    method: "POST",
    // A scheduled cancel ends the plan at the period end (not a pause).
    body: mode === "scheduled" ? { mode, onExecute: "cancel" } : { mode },
  });
}

/** Undo a scheduled cancel: the subscription renews again. */
export function resumeCreemSubscription(subscriptionId: string): Promise<Record<string, unknown>> {
  return creemFetch(`/subscriptions/${encodeURIComponent(subscriptionId)}/resume`, { method: "POST" });
}

/**
 * Move a subscription to another product now. Creem charges the difference for
 * the days left (or refunds it when the new plan is cheaper).
 */
export function changeCreemSubscriptionProduct(
  subscriptionId: string,
  productId: string,
): Promise<Record<string, unknown>> {
  return creemFetch(`/subscriptions/${encodeURIComponent(subscriptionId)}/upgrade`, {
    method: "POST",
    body: { product_id: productId, update_behavior: "proration-charge-immediately" },
  });
}

export type CreemTransaction = {
  id: string;
  amount: number;
  amount_paid?: number | null;
  refunded_amount?: number | null;
  currency: string;
  status: string;
  created_at: string | number;
};

/** A customer's payments, newest first. */
export async function listCreemTransactions(customerId: string): Promise<CreemTransaction[]> {
  const query = new URLSearchParams({ customer_id: customerId, page_number: "1", page_size: "24" });
  const result = await creemFetch<{ items?: CreemTransaction[] }>(`/transactions/search?${query}`, { method: "GET" });
  return Array.isArray(result.items) ? result.items : [];
}

export async function createCreemPortalLink(customerId: string): Promise<string> {
  const result = await creemFetch<{ customer_portal_link?: string }>("/customers/billing", {
    method: "POST",
    body: { customer_id: customerId },
  });
  if (!result.customer_portal_link) throw new CreemApiError(502, "creem_no_portal_link");
  return result.customer_portal_link;
}
