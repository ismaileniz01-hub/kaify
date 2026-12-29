export type PlanId = "essential" | "pro" | "premium";
export type BillingInterval = "monthly" | "yearly";

/**
 * The one-time payment offered beside the plans (EUR). The amount charged is
 * the price of the Creem product in CREEM_PRODUCT_ONE_TIME, so keep the two
 * equal. One order that grants Premium for life (lib/services/creem-lifetime.ts).
 */
export const ONE_TIME_PRICE_EUR = 3400;

/** Annual billing = 12 months at 20% off the monthly price. */
export const YEARLY_DISCOUNT = 0.2;

/** Yearly discount as a whole percent, for badges ("20% less"). */
export const YEARLY_DISCOUNT_PERCENT = Math.round(YEARLY_DISCOUNT * 100);

export type PricingPlan = {
  id: PlanId;
  name: string;
  /** Monthly subscription price (USD). */
  priceMonthly: number;
  /* What the plan allows: the same numbers as `tier_limits` in the database
     (tests/unit/pricing-plans.test.ts compares the two). */
  tokensMonthly: number;
  mealPhotosDaily: number;
  bodyPhotosWeekly: number;
  recommended?: true;
};

export const PRICING_PLANS: PricingPlan[] = [
  {
    id: "essential",
    name: "Essential",
    priceMonthly: 14.99,
    tokensMonthly: 10_000_000,
    mealPhotosDaily: 2,
    bodyPhotosWeekly: 1,
  },
  {
    id: "pro",
    name: "Pro",
    priceMonthly: 24.99,
    tokensMonthly: 25_000_000,
    mealPhotosDaily: 3,
    bodyPhotosWeekly: 2,
    recommended: true,
  },
  {
    id: "premium",
    name: "Premium",
    priceMonthly: 34.99,
    tokensMonthly: 40_000_000,
    mealPhotosDaily: 5,
    bodyPhotosWeekly: 3,
  },
];

/**
 * What one everyday message and its answer use, on average. Only for the
 * "about n messages" line, which the pages always call an estimate.
 */
const TOKENS_PER_MESSAGE = 20_000;

export function messagesPerMonth(plan: Pick<PricingPlan, "tokensMonthly">): number {
  return plan.tokensMonthly / TOKENS_PER_MESSAGE;
}

export function getYearlyTotal(plan: Pick<PricingPlan, "priceMonthly">): number {
  return roundMoney(plan.priceMonthly * 12 * (1 - YEARLY_DISCOUNT));
}

export function getYearlyMonthlyEquivalent(plan: Pick<PricingPlan, "priceMonthly">): number {
  return roundMoney(getYearlyTotal(plan) / 12);
}

export function formatPrice(amount: number): string {
  return `$${amount.toFixed(2)}`;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}
