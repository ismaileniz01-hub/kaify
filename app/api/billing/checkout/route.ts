import { randomUUID } from "crypto";
import { z } from "zod";
import { ApiError } from "@/lib/api/errors";
import { defineRoute } from "@/lib/api/route-handler";
import { parseJsonWithLimit } from "@/lib/security/body-limit";
import { resolveAppUrl } from "@/lib/app-url";
import { checkoutDonePath } from "@/lib/auth/post-auth-redirect";
import {
  getCreemOneTimeProductId,
  getCreemProductId,
  getCreemTrialProductId,
  isCreemServerConfigured,
  PLAN_TIER,
} from "@/lib/billing/creem-config";
import { createCreemCheckout } from "@/lib/billing/creem-server";
import { retryWindowStart } from "@/lib/billing/subscription-state";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { logger } from "@/lib/logger";
import { trialUsedOrPaid } from "@/lib/services/creem-trial";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const requestSchema = z.object({
  /**
   * "one_time": the €3,400 lifetime order; its webhook grants Premium for life.
   * "trial": the $1.99 paid 3-day trial (one order, once per account).
   */
  planId: z.enum(["essential", "pro", "premium", "one_time", "trial"]),
  interval: z.enum(["monthly", "yearly"]).default("monthly"),
  /** Immediate performance requested; withdrawal right acknowledged (/refund §3). */
  withdrawalConsent: z.literal(true),
  discountCode: z
    .string()
    .trim()
    .max(64)
    .regex(/^[A-Za-z0-9_-]*$/)
    .optional(),
});

/**
 * POST /api/billing/checkout — create a Creem hosted checkout for the signed-in
 * user and return its URL. The user id, plan and the withdrawal acknowledgement
 * time are written server-side into the checkout metadata, which Creem echoes
 * on the webhooks that grant access.
 */
export const POST = defineRoute(
  {
    route: "POST /api/billing/checkout",
    auth: "user",
    rateLimit: "billing_checkout",
    requireTermsConsent: true,
  },
  async ({ user, request }) => {
    if (!isCreemServerConfigured()) {
      throw new ApiError("SERVICE_UNAVAILABLE", "Checkout is not available right now.");
    }

    const parsed = requestSchema.safeParse(await parseJsonWithLimit(request, 4 * 1024));
    if (!parsed.success) {
      throw new ApiError("VALIDATION_ERROR", "Choose a plan and confirm the withdrawal notice.");
    }
    const { planId, interval, discountCode } = parsed.data;

    // A one-time order: no subscription to clash with and no discount codes.
    // The webhook grants lifetime Premium (lib/services/creem-lifetime.ts).
    if (planId === "one_time") {
      const oneTimeProduct = getCreemOneTimeProductId();
      if (!oneTimeProduct) {
        throw new ApiError("SERVICE_UNAVAILABLE", "This payment is not available right now.");
      }
      const order = await createCreemCheckout({
        product_id: oneTimeProduct,
        request_id: randomUUID(),
        success_url: `${resolveAppUrl()}${checkoutDonePath("premium_max")}`,
        ...(user.email ? { customer: { email: user.email } } : {}),
        metadata: {
          user_id: user.id,
          plan: "one_time",
          interval: "one_time",
          withdrawal_waiver_at: new Date().toISOString(),
        },
      });
      if (!order.checkout_url?.startsWith("https://")) {
        logger.error("[billing] creem checkout without url", { checkoutId: order.id });
        throw new ApiError("INTERNAL_ERROR", "Checkout could not be started.");
      }
      return { url: order.checkout_url };
    }

    // The paid 3-day trial: one card order, once per account, never renews.
    // Its webhook grants the trial tier (lib/services/creem-trial.ts).
    if (planId === "trial") {
      const trialProduct = getCreemTrialProductId();
      if (!trialProduct) {
        throw new ApiError("SERVICE_UNAVAILABLE", "The trial is not available right now.");
      }
      if (await trialUsedOrPaid(createAdminSupabaseClient(), user.id)) {
        throw new ApiError("CONFLICT", "The trial is for new members. Pick a plan to continue.");
      }
      const order = await createCreemCheckout({
        product_id: trialProduct,
        request_id: randomUUID(),
        success_url: `${resolveAppUrl()}${checkoutDonePath("trial")}`,
        ...(user.email ? { customer: { email: user.email } } : {}),
        metadata: {
          user_id: user.id,
          plan: "trial",
          interval: "one_time",
          withdrawal_waiver_at: new Date().toISOString(),
        },
      });
      if (!order.checkout_url?.startsWith("https://")) {
        logger.error("[billing] creem checkout without url", { checkoutId: order.id });
        throw new ApiError("INTERNAL_ERROR", "Checkout could not be started.");
      }
      return { url: order.checkout_url };
    }

    const productId = getCreemProductId(planId, interval);
    if (!productId) {
      throw new ApiError("SERVICE_UNAVAILABLE", "This plan is not available right now.");
    }

    const admin = createAdminSupabaseClient();
    const { data: live, error } = await admin
      .from("creem_subscriptions")
      .select("subscription_id")
      .eq("user_id", user.id)
      // A failed renewal Creem may still collect blocks too: with a second
      // plan the member could pay twice. They update the card on /membership.
      .or(
        `status.in.(active,scheduled_cancel,past_due),and(status.in.(expired,unpaid),updated_at.gte.${retryWindowStart()})`,
      )
      .limit(1);
    if (error) throw error;
    if (live && live.length > 0) {
      throw new ApiError("CONFLICT", "You already have a plan. Change it under Settings, Membership.");
    }

    // K-133: an influencer code typed at checkout is attributed in the
    // checkout metadata (Creem echoes it on the webhooks), so commissions can
    // be paid. Creem applies the discount itself: the same code must exist as
    // a Creem discount.
    let influencerCode: string | null = null;
    if (discountCode) {
      const { data: influencer } = await admin
        .from("influencer_codes")
        .select("code")
        .eq("code", discountCode.toUpperCase())
        .eq("is_active", true)
        .maybeSingle();
      influencerCode = influencer?.code ?? null;
    }

    const checkout = await createCreemCheckout({
      product_id: productId,
      request_id: randomUUID(),
      success_url: `${resolveAppUrl()}${checkoutDonePath(PLAN_TIER[planId])}`,
      ...(user.email ? { customer: { email: user.email } } : {}),
      ...(discountCode ? { discount_code: discountCode } : {}),
      metadata: {
        user_id: user.id,
        plan: planId,
        interval,
        withdrawal_waiver_at: new Date().toISOString(),
        ...(influencerCode ? { influencer_code: influencerCode } : {}),
      },
    });

    if (!checkout.checkout_url?.startsWith("https://")) {
      logger.error("[billing] creem checkout without url", { checkoutId: checkout.id });
      throw new ApiError("INTERNAL_ERROR", "Checkout could not be started.");
    }
    return { url: checkout.checkout_url };
  },
);
