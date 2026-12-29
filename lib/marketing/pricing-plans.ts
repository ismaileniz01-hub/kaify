
export type PlanId = "essential" | "pro" | "premium";

/**
 * The one-time payment offered beside the plans (EUR). The amount charged is
 * the price of the Creem product in CREEM_PRODUCT_ONE_TIME, so keep the two
 * equal. One order that grants Premium for life (lib/services/creem-lifetime.ts).
 */
export const ONE_TIME_PRICE_EUR = 3400;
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

export const ELSEWHERE_TOTAL = roundMoney(Object.values(ELSEWHERE_PRICE).reduce((sum, price) => sum + price, 0));

/** Annual billing = 12 months at 20% off the monthly price. */
export const YEARLY_DISCOUNT = 0.2;

/** Yearly discount as a whole percent, for badges ("-20%"). */
export const YEARLY_DISCOUNT_PERCENT = Math.round(YEARLY_DISCOUNT * 100);

export type PlanFeature = {
  label: string;
  essential: string | boolean;
  pro: string | boolean;
  premium: string | boolean;
  highlight?: boolean;
};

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

export const PRICING_PLANS: PricingPlan[] = [
  {
    id: "essential",
    name: "Essential",
    priceMonthly: 14.99,
    tagline: "Start strong",
    description: "Everything you need to start and keep going.",
    accent: "zinc",
    usage: 1,
    perks: [
      "Four AI coaches, there every day",
      "Alex: a workout plan that changes with your day",
      "Maya: calories from 2 meal photos a day",
      "Leo: body analysis from 1 photo a week",
      "Kai: the dragon who keeps you coming back",
      "110 exercises with moving demos",
      "Calories, water, steps and weight in one place",
    ],
    missing: [
      "Team Chat with all four coaches",
      "Photos for all three main meals",
      "More than 1 body analysis a week",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    priceMonthly: 24.99,
    tagline: "The full team, every week",
    description: "The step where your coaches meet. Every week they look at your training, food and progress together.",
    popular: true,
    accent: "purple",
    usage: 2.5,
    perks: [
      "Everything in Essential, and:",
      "Team Chat: four coaches look at your week together",
      "Training, food and progress in one meeting",
      "Maya: 3 meals a day, breakfast, lunch and dinner",
      "Leo: 2 analyses a week, see changes more often",
      "2.5x more questions to your coaches",
    ],
    missing: [
      "Photos for snacks too",
      "3 body analyses a week",
    ],
  },
  {
    id: "premium",
    name: "Deluxe",
    priceMonthly: 34.99,
    tagline: "Nothing left out",
    description: "The top step. For people who ask their coaches everything and log every bite.",
    accent: "amber",
    usage: 4,
    perks: [
      "Everything in Pro included:",
      "Team Chat: four coaches look at your week together",
      "Training, food and progress in one meeting",
      "Alex: a workout plan that changes with your day",
      "Maya: 5 meals a day, snacks included",
      "Leo: 3 analyses a week, the closest follow-up",
      "Kai: the dragon who keeps you coming back",
      "4x more questions to your coaches",
      "Calories, water, steps and weight in one place",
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

/** What stays in the pocket each month against ELSEWHERE_TOTAL, in whole dollars, rounded down. */
export function getMonthlySaving(
  plan: Pick<PricingPlan, "priceMonthly" | "priceYearlyTotal">,
  interval: BillingInterval,
): string {
  const price = interval === "monthly" ? plan.priceMonthly : getYearlyMonthlyEquivalent(plan);
  return `$${Math.floor(ELSEWHERE_TOTAL - price)}`;
}

export const PLAN_COMPARISON: PlanFeature[] = [
  {
    label: "Best for",
    essential: "A question or two a day",
    pro: "Training most of the week",
    premium: "Asking everything",
    highlight: true,
  },
  {
    label: "AI coaching team (Alex, Maya, Leo & Kai)",
    essential: true,
    pro: true,
    premium: true,
  },
  {
    label: "Usage",
    essential: "Great",
    pro: "2.5x",
    premium: "4x",
    highlight: true,
  },
  {
    label: "Meal photos for Maya",
    essential: "2 / day",
    pro: "3 / day",
    premium: "5 / day",
    highlight: true,
  },
  {
    label: "Body photos for Leo",
    essential: "1 / week",
    pro: "2 / week",
    premium: "3 / week",
    highlight: true,
  },
  {
    label: "Progress by day, week and month",
    essential: true,
    pro: true,
    premium: true,
  },
  {
    label: "Meals saved only after your yes",
    essential: true,
    pro: true,
    premium: true,
  },
  {
    label: "Daily streak, gems & Freezies",
    essential: true,
    pro: true,
    premium: true,
  },
  {
    label: "Kai dragon companion & evolutions",
    essential: true,
    pro: true,
    premium: true,
  },
  {
    label: "Global & country leaderboards",
    essential: true,
    pro: true,
    premium: true,
  },
  {
    label: "Push notifications & reminders",
    essential: true,
    pro: true,
    premium: true,
  },
  {
    label: "Weekly Team Chat with all four coaches",
    essential: false,
    pro: true,
    premium: true,
    highlight: true,
  },
  {
    label: "110 exercises with moving demos",
    essential: true,
    pro: true,
    premium: true,
  },
  {
    label: "Workout plan that changes with your day",
    essential: true,
    pro: true,
    premium: true,
  },
  {
    label: "Support answered by a person",
    essential: true,
    pro: true,
    premium: true,
  },
];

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
