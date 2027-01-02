import { PLAN_LIMITS, PRICING_PLANS, type PricingPlan } from "@/lib/marketing/pricing-plans";

export type PlanNeeds = {
  /** Meals photographed on a normal day. */
  meals: number;
  /** Body analyses a week. */
  body: number;
  /** How much talking, against Essential. */
  usage: number;
  team: boolean;
};

/** The lowest plan that covers every need; the top one when nothing covers all. */
export function matchPlan(needs: PlanNeeds): PricingPlan {
  return (
    PRICING_PLANS.find((plan) => {
      const limits = PLAN_LIMITS[plan.id];
      return (
        limits.meals >= needs.meals &&
        limits.body >= needs.body &&
        plan.usage >= needs.usage &&
        (limits.team || !needs.team)
      );
    }) ?? PRICING_PLANS[PRICING_PLANS.length - 1]
  );
}
