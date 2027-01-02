
export type PlanId = "essential" | "pro" | "premium";

export type BillingInterval = "monthly" | "yearly";

/**
 * What the same kinds of help cost when bought one by one: monthly US prices,
 * December 2026. The site names the kind of service, never the competitor
 * (Ticari Reklam Yönetmeliği, art. 8). Taken from:
 * calories: Cal AI, $9.99 as reported by most reviews (eesel.ai/blog/cal-ai-pricing)
 * workout: Fitbod, $15.99 (sensai.fit/blog/fitbod-review-2026)
 * body: PhysiqueAI, $12.99 (usephysiqueai.com/pricing)
 * habit: Finch Plus, $7.99, the lowest of two reports (joingerald.com, finch-app-cost)
 * coach: Future, $149, its lowest prepaid price (sensai.fit/blog/future-app-review-2026)
 */
export const ELSEWHERE_PRICE = { calories: 9.99, workout: 15.99, body: 12.99, habit: 7.99, coach: 149 } as const;

/**
 * Those apps cost the same however much they are used; coaching costs more the
 * closer it gets. Each plan is therefore set against the coaching of its own
 * step, at the lowest price of that step:
 * essential: as above
 * pro: weekly check-ins, from $199 (gymkee.com/blog/online-fitness-coaching-packages)
 * premium: full service with same-day answers, from $299 (same guide). For
 *   comparison, Future lists $179 and $379 for its two steps (future.co/pricing).
 */
export const ELSEWHERE_COACH: Record<PlanId, number> = {
  essential: ELSEWHERE_PRICE.coach,
  pro: 199,
  premium: 299,
};

/** The four apps and the coaching of the same step, bought one by one for a month. */
export function getElsewhereTotal(plan: Pick<PricingPlan, "id">): number {
  const { calories, workout, body, habit } = ELSEWHERE_PRICE;
  return roundMoney(calories + workout + body + habit + ELSEWHERE_COACH[plan.id]);
}

/** Annual billing = 12 months at 20% off the monthly price. */
export const YEARLY_DISCOUNT = 0.2;

/** Yearly discount as a whole percent, for badges ("-20%"). */
export const YEARLY_DISCOUNT_PERCENT = Math.round(YEARLY_DISCOUNT * 100);

export type PricingPlan = {
  id: PlanId;
  name: string;
  /** Monthly subscription price (USD). */
  priceMonthly: number;
  /**
   * Optional override for annual total. When omitted, derived from
   * `priceMonthly * 12 * (1 - YEARLY_DISCOUNT)`.
   */
  priceYearlyTotal?: number;
  tagline: string;
  description: string;
  popular?: boolean;
  accent: "zinc" | "purple" | "amber";
  /** Talking allowance against Essential (10M, 25M and 40M tokens a month). */
  usage: number;
  perks: string[];
  /** What only a higher plan has. */
  missing: string[];
};

/** Drawn in green on every card, so it reads as a promise and not as one more row. */
export const NO_ADS_PERK = "0 ads";

export const PRICING_PLANS: PricingPlan[] = [
  {
    id: "essential",
    name: "Essential",
    priceMonthly: 14.99,
    tagline: "Start strong",
    description: "Everything you need to get going.",
    accent: "zinc",
    usage: 1,
    perks: [
      "Alex: plans with sets, reps and kilos",
      "110 exercises: 78 gym, 32 home",
      "Maya: 2 meal photos a day (60 a month)",
      "4 values a meal: kcal, protein, carbs, fat",
      "Leo: 1 body analysis a week (52 a year)",
      "8 muscle groups, scored out of 100",
      "Kai: 4 levels, the last on day 120",
      NO_ADS_PERK,
    ],
    missing: ["Weekly Team Chat with four coaches", "3 meal photos a day"],
  },
  {
    id: "pro",
    name: "Pro",
    priceMonthly: 24.99,
    tagline: "The full team, every week",
    description: "Your coaches meet about you every week.",
    popular: true,
    accent: "purple",
    usage: 2.5,
    perks: [
      "Everything in Essential, and:",
      "1 Team Chat a week (52 a year)",
      "4 coaches look at your week together",
      "Maya: 3 meal photos a day (90 a month)",
      "50% more meal photos than Essential",
      "Leo: 2 body analyses a week (104 a year)",
      "2x the body analyses of Essential",
      NO_ADS_PERK,
    ],
    missing: ["5 meal photos a day, snacks too", "3 body analyses a week"],
  },
  {
    id: "premium",
    name: "Deluxe",
    priceMonthly: 34.99,
    tagline: "Nothing left out",
    description: "For people who log every single bite.",
    accent: "amber",
    usage: 4,
    perks: [
      "Everything in Pro included:",
      "1 Team Chat a week (52 a year)",
      "4 coaches look at your week together",
      "Maya: 5 meal photos a day (150 a month)",
      "2.5x the meal photos of Essential",
      "Leo: 3 body analyses a week (156 a year)",
      "3x the body analyses of Essential",
      "Alex: 110 exercises, 78 gym and 32 home",
      "Kai: 4 levels, the last on day 120",
      NO_ADS_PERK,
    ],
    missing: [],
  },
];

export function getYearlyTotal(plan: Pick<PricingPlan, "priceMonthly" | "priceYearlyTotal">): number {
  if (plan.priceYearlyTotal != null) return plan.priceYearlyTotal;
  return roundMoney(plan.priceMonthly * 12 * (1 - YEARLY_DISCOUNT));
}

export function getYearlyMonthlyEquivalent(
  plan: Pick<PricingPlan, "priceMonthly" | "priceYearlyTotal">,
): number {
  return roundMoney(getYearlyTotal(plan) / 12);
}

export function getDisplayPrice(
  plan: Pick<PricingPlan, "priceMonthly" | "priceYearlyTotal">,
  interval: BillingInterval,
): { amount: number; suffix: string; billedNote: string } {
  if (interval === "monthly") {
    return {
      amount: plan.priceMonthly,
      suffix: "/ month",
      billedNote: "Billed monthly",
    };
  }
  const yearlyTotal = getYearlyTotal(plan);
  return {
    amount: getYearlyMonthlyEquivalent(plan),
    suffix: "/ month",
    billedNote: `${formatPrice(yearlyTotal)} billed yearly · save ${YEARLY_DISCOUNT_PERCENT}%`,
  };
}

/**
 * The plan divided by the days of a year, to the cent. Always show it with the
 * amount that is really charged (getChargedAmount) next to it.
 */
export function getDailyPrice(
  plan: Pick<PricingPlan, "priceMonthly" | "priceYearlyTotal">,
  interval: BillingInterval,
): number {
  return roundMoney((interval === "monthly" ? plan.priceMonthly * 12 : getYearlyTotal(plan)) / 365);
}

/** What leaves the card: once a month or once a year. */
export function getChargedAmount(
  plan: Pick<PricingPlan, "priceMonthly" | "priceYearlyTotal">,
  interval: BillingInterval,
): number {
  return interval === "monthly" ? plan.priceMonthly : getYearlyTotal(plan);
}

/** What a year costs less when it is paid at once. */
export function getYearlySaving(plan: Pick<PricingPlan, "priceMonthly" | "priceYearlyTotal">): number {
  return roundMoney(plan.priceMonthly * 12 - getYearlyTotal(plan));
}

/** What stays in the pocket each month against getElsewhereTotal, in whole dollars, rounded down. */
export function getMonthlySaving(
  plan: Pick<PricingPlan, "id" | "priceMonthly" | "priceYearlyTotal">,
  interval: BillingInterval,
): string {
  const price = interval === "monthly" ? plan.priceMonthly : getYearlyMonthlyEquivalent(plan);
  return `$${Math.floor(getElsewhereTotal(plan) - price)}`;
}

/** What each plan allows, as in the tier_limits table (photos a day, analyses a week). */
export const PLAN_LIMITS: Record<PlanId, { tokens: number; meals: number; body: number; team: boolean }> = {
  essential: { tokens: 10_000_000, meals: 2, body: 1, team: false },
  pro: { tokens: 25_000_000, meals: 3, body: 2, team: true },
  premium: { tokens: 40_000_000, meals: 5, body: 3, team: true },
};

export function formatPrice(amount: number): string {
  return `$${amount.toFixed(2)}`;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

/** @deprecated Use priceMonthly — kept for teaser components. */
export function planMonthlyPrice(plan: PricingPlan): number {
  return plan.priceMonthly;
}
