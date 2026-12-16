import { ApiError } from "@/lib/api/errors";
import { aiCopy } from "@/lib/ai/ai-copy";
import {
  checkAndIncrementUsage,
  refundUsage,
} from "@/lib/services/usage-limit.service";
import type { UsageCheckResult, UsageResource } from "@/lib/types/database.types";

/**
 * The "text_tokens" allowance counts coach messages, not model tokens: each
 * coach reply (and each team-chat turn) costs one, reserved atomically before
 * the AI call and refunded if it fails. Plans list these as messages a month.
 */
export const CHAT_MESSAGE_COST = 1;

function quotaMessage(resource: UsageResource, locale?: string): string {
  switch (resource) {
    case "text_tokens":
      return aiCopy(locale, "quota_text");
    case "maya_photo":
      return aiCopy(locale, "quota_maya_photo");
    case "leo_photo":
      return aiCopy(locale, "quota_leo_photo");
    default:
      return aiCopy(locale, "quota_generic");
  }
}

function assertAllowed(
  result: UsageCheckResult,
  resource: UsageResource,
  locale?: string,
): void {
  if (!result.allowed) {
    throw new ApiError("QUOTA_EXCEEDED", quotaMessage(resource, locale), {
      warning_trigger: result.warning_trigger ?? "LIMIT_100",
      resource: result.resource,
      used: result.used,
      limit: result.limit,
      period: result.period ?? undefined,
    });
  }
}

export type QuotaParams = {
  userId: string;
  resource: UsageResource;
  locale?: string;
};

/** Read-only quota probe (amount=0). Prefer reserveQuota for AI routes. */
export async function checkQuotaGuard(
  params: QuotaParams,
): Promise<UsageCheckResult> {
  const result = await peekQuota(params);
  assertAllowed(result, params.resource, params.locale);
  return result;
}

/** Current usage without throwing when the user is already at cap. */
export async function peekQuota(params: QuotaParams): Promise<UsageCheckResult> {
  return checkAndIncrementUsage({
    userId: params.userId,
    resource: params.resource,
    amount: 0,
  });
}

/**
 * Atomically reserves quota before an AI call.
 * Prevents concurrent requests from bypassing limits (TOCTOU fix).
 */
export async function reserveQuota(params: {
  userId: string;
  resource: UsageResource;
  amount: number;
  locale?: string;
}): Promise<UsageCheckResult> {
  const result = await checkAndIncrementUsage({
    userId: params.userId,
    resource: params.resource,
    amount: params.amount,
  });
  assertAllowed(result, params.resource, params.locale);
  return result;
}

/** Records additional consumption after a reservation (e.g. actual token count).
 * Caps to remaining quota so settle never silently drops overages under a soft deny.
 */
export async function settleQuota(params: {
  userId: string;
  resource: UsageResource;
  amount: number;
}): Promise<UsageCheckResult | null> {
  if (params.amount <= 0) return null;

  const probe = await checkAndIncrementUsage({
    userId: params.userId,
    resource: params.resource,
    amount: 0,
  });
  const room = Math.max(0, Number(probe.remaining ?? 0));
  const amount = Math.min(params.amount, room);
  if (amount <= 0) {
    // Already at cap — keep the reserved portion counted; do not pretend settle failed.
    return { ...probe, allowed: true };
  }

  const result = await checkAndIncrementUsage({
    userId: params.userId,
    resource: params.resource,
    amount,
  });
  // Cap means extras beyond hard limit are truncated, not a hard abort after AI work.
  return { ...result, allowed: true };
}

/** Increments usage without a prior reservation (e.g. team chat). */
export async function consumeQuota(params: {
  userId: string;
  resource: UsageResource;
  amount: number;
}): Promise<UsageCheckResult> {
  return checkAndIncrementUsage({
    userId: params.userId,
    resource: params.resource,
    amount: params.amount,
  });
}

/** Returns reserved quota when an AI call fails after reservation. */
export async function refundQuota(params: {
  userId: string;
  resource: UsageResource;
  amount: number;
}): Promise<void> {
  if (params.amount <= 0) return;
  await refundUsage(params);
}
