/** Which of a member's mirrored Creem subscriptions speaks for the account. */

export type SubscriptionRow = { status: string | null; updated_at?: string | null };

const RUNNING = new Set(["active", "scheduled_cancel", "past_due"]);
/**
 * "expired" and "unpaid" are failed renewals Creem may still collect. After
 * this long without news they count as over, so the member can buy again.
 */
const RETRY_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
export const retryWindowStart = (now = Date.now()) => new Date(now - RETRY_WINDOW_MS).toISOString();
const CANCELED = new Set(["canceled", "cancelled"]);

const norm = (row: SubscriptionRow | null | undefined) => (row?.status ?? "").toLowerCase();

/** One-time lifetime orders share the table under a `lifetime:<order>` id. */
export const isLifetimeRow = (id: string | null | undefined) => Boolean(id?.startsWith("lifetime:"));

/** The paid 7-day trial order, mirrored as `trial:<order>` (never a subscription). */
export const isTrialRow = (id: string | null | undefined) => Boolean(id?.startsWith("trial:"));

/** A running subscription wins over ended ones; otherwise the newest row. */
export function currentSubscription<T extends SubscriptionRow>(rows: readonly T[]): T | null {
  const newest = [...rows].sort((a, b) => (b.updated_at ?? "").localeCompare(a.updated_at ?? ""));
  return newest.find((row) => RUNNING.has(norm(row))) ?? newest[0] ?? null;
}

/** The renewal payment failed and can still go through with a working card. */
export function hasPaymentIssue(row: SubscriptionRow | null): boolean {
  const status = norm(row);
  if (status === "past_due") return true;
  if (status !== "expired" && status !== "unpaid") return false;
  return !row?.updated_at || Date.parse(row.updated_at) >= Date.parse(retryWindowStart());
}
export const isCanceled = (row: SubscriptionRow | null) => CANCELED.has(norm(row));
