import { messagesPerMonth, type PricingPlan } from "@/lib/marketing/pricing-plans";

type Translate = (key: string, vars?: Record<string, string | number>) => string;
export type PlanFact = { text: string; off?: true };

/** The four things in which the plans differ, in the same order on every card. */
export function planFacts(plan: PricingPlan, t: Translate, lang: string): PlanFact[] {
  const n = (value: number) => value.toLocaleString(lang);
  return [
    { text: t("site.price.f.messages", { n: n(messagesPerMonth(plan)) }) },
    { text: t("site.price.f.meals", { n: n(plan.mealPhotosDaily) }) },
    {
      text:
        plan.bodyPhotosWeekly === 1
          ? t("site.price.f.body_one")
          : t("site.price.f.body", { n: n(plan.bodyPhotosWeekly) }),
    },
    plan.id === "essential"
      ? { text: t("site.price.f.team_no"), off: true }
      : { text: t("site.price.f.team") },
  ];
}
