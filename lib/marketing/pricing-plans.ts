
export type PlanId = "essential" | "pro" | "premium";

/**
 * The one-time payment offered beside the plans (EUR). The amount charged is
 * the price of the Creem product in CREEM_PRODUCT_ONE_TIME, so keep the two
 * equal. One order that grants Premium for life (lib/services/creem-lifetime.ts).
 */
export const ONE_TIME_PRICE_EUR = 3400;
export type BillingInterval = "monthly" | "yearly";

export type ElsewhereStackItem = {
  key: "trainer" | "nutritionist" | "app";
  /** How many of them in a month. */
  count: number;
  amount: number;
  icon: string;
};

/**
 * The lowest usual US price of the same kind of help. Only figures with a
 * public source may be shown on the site:
 * trainer $50-90 a session: https://www.trainerize.com/blog/how-much-to-charge-for-personal-training/
 * nutritionist $70-100 a visit: https://www.noom.com/blog/how-much-does-it-cost-to-see-a-nutritionist/
 * calorie app $10+ a month: MyFitnessPal Premium is reported at $19.99 a month (December 2026)
 */
export const ELSEWHERE_PRICE = { trainer: 50, nutritionist: 70, app: 10 } as const;

/** Trainer sessions set beside each plan: one, two, or one a week. */
const SESSIONS_BY_PLAN: Record<PlanId, number> = { essential: 1, pro: 2, premium: 4 };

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
  perks: string[];
};

export const PRICING_PLANS: PricingPlan[] = [
  {
    id: "essential",
    name: "Essential",
    priceMonthly: 14.99,
    tagline: "Start strong",
    description:
      "For a question or two a day. The whole team, your analytics and Kai by your side.",
    accent: "zinc",
    perks: [
      "All 4 AI coaches, one memory",
      "About 500 messages a month",
      "2 meal photos a day",
      "1 body photo a week",
      "110 exercises with moving demos",
      "Streaks, gems & Kai",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    priceMonthly: 24.99,
    tagline: "The full team, every week",
    description:
      "For people who train most of the week. More room to talk, more photos and the weekly Team Chat.",
    popular: true,
    accent: "purple",
    perks: [
      "Everything in Essential",
      "Weekly Team Chat with all four coaches",
      "About 1,250 messages a month",
      "3 meal photos a day",
      "2 body photos a week",
    ],
  },
  {
    id: "premium",
    name: "Premium",
    priceMonthly: 34.99,
    tagline: "Ask them everything",
    description:
      "For people who ask their coaches everything. The highest limits we offer.",
    accent: "amber",
    perks: [
      "Everything in Pro",
      "About 2,000 messages a month",
      "5 meal photos a day",
      "3 body photos a week",
      "Your support request is answered first",
    ],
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

export type PlanSavings = {
  monthlyVsElsewhere: number;
  yearlyVsElsewhere: number;
  elsewhereMonthly: number;
  elsewhereYearly: number;
  kaifyMonthly: number;
  kaifyYearly: number;
};

export function getElsewhereStackItems(planId: PlanId): ElsewhereStackItem[] {
  const sessions = SESSIONS_BY_PLAN[planId];
  return [
    { key: "trainer", count: sessions, amount: sessions * ELSEWHERE_PRICE.trainer, icon: "🏋️" },
    { key: "nutritionist", count: 1, amount: ELSEWHERE_PRICE.nutritionist, icon: "🥗" },
    { key: "app", count: 1, amount: ELSEWHERE_PRICE.app, icon: "📊" },
  ];
}

export function getElsewhereMonthlyBase(planId: PlanId): number {
  return getElsewhereStackItems(planId).reduce((sum, item) => sum + item.amount, 0);
}

export function getPlanSavings(
  plan: Pick<PricingPlan, "id" | "priceMonthly" | "priceYearlyTotal">,
): PlanSavings {
  const kaifyMonthly = plan.priceMonthly;
  const kaifyYearly = getYearlyTotal(plan);
  const elsewhereMonthly = getElsewhereMonthlyBase(plan.id);
  const elsewhereYearly = elsewhereMonthly * 12;

  return {
    monthlyVsElsewhere: Math.max(0, roundMoney(elsewhereMonthly - kaifyMonthly)),
    yearlyVsElsewhere: Math.max(0, roundMoney(elsewhereYearly - kaifyYearly)),
    elsewhereMonthly,
    elsewhereYearly,
    kaifyMonthly,
    kaifyYearly,
  };
}

export function formatSavings(amount: number): string {
  const rounded = Math.floor(amount);
  return `$${rounded.toLocaleString("en-US")}+`;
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
    label: "Messages a month, estimated",
    essential: "500",
    pro: "1,250",
    premium: "2,000",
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
    label: "One memory for all coaches",
    essential: true,
    pro: true,
    premium: true,
  },
  {
    label: "Support from a person",
    essential: "Within 24 hours, usually",
    pro: "Within 24 hours, usually",
    premium: "First in line",
    highlight: true,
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
