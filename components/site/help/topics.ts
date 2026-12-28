import { TRIAL_DAYS, TRIAL_PRICE_USD } from "@/lib/billing/trial";
import { SUPPORT_EMAIL } from "@/lib/legal/constants";
import { formatPrice } from "@/lib/marketing/pricing-plans";

/** Topic and number of its questions: help.<topic>.<1..n>.q and .a */
export const HELP_TOPICS = [
  ["start", 5],
  ["coaches", 5],
  ["training", 5],
  ["food", 5],
  ["body", 3],
  ["kai", 4],
  ["team", 2],
  ["plans", 6],
  ["account", 6],
  ["privacy", 3],
  ["trouble", 2],
] as const;

/** What the answers may name; the numbers come from where they are charged. */
export const HELP_FACTS = {
  days: TRIAL_DAYS,
  trial: formatPrice(TRIAL_PRICE_USD),
  email: SUPPORT_EMAIL,
};

export function helpQuestions(
  t: (key: string, vars?: Record<string, string | number>) => string,
) {
  return HELP_TOPICS.map(([id, count]) => ({
    id,
    title: t(`help.cat.${id}`),
    items: Array.from({ length: count }, (_, index) => {
      const key = `help.${id}.${index + 1}`;
      return { id: `${id}-${index + 1}`, q: t(`${key}.q`, HELP_FACTS), a: t(`${key}.a`, HELP_FACTS) };
    }),
  }));
}
