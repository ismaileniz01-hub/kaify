import { canUseTeamChat } from "@/lib/billing/team-chat-access";
import { TRIAL_DAYS, TRIAL_PRICE_USD } from "@/lib/billing/trial";
import { PRIVACY_EMAIL } from "@/lib/legal/constants";
import {
  PRICING_PLANS,
  YEARLY_DISCOUNT_PERCENT,
  formatPrice,
  getYearlyTotal,
  messagesPerMonth,
} from "@/lib/marketing/pricing-plans";
import { seoAbsoluteUrl } from "@/lib/seo/origin";

/**
 * /llms.txt — plain-language summary for AI assistants and AI search
 * (ChatGPT, Gemini, Perplexity, Claude). See https://llmstxt.org.
 * Prerendered at build time; served from cache like the marketing pages.
 */
export const dynamic = "force-static";

export function GET() {
  const url = (path: string) => seoAbsoluteUrl(path);
  const prices = PRICING_PLANS.map((plan) => formatPrice(plan.priceMonthly)).join(", ");
  const plans = PRICING_PLANS.map((plan) => {
    const team = canUseTeamChat(plan.id === "premium" ? "premium_max" : plan.id);
    return [
      `- ${plan.name}: ${formatPrice(plan.priceMonthly)} a month or ${formatPrice(getYearlyTotal(plan))} a year.`,
      `About ${messagesPerMonth(plan)} messages a month (estimate),`,
      `${plan.mealPhotosDaily} meal photos a day,`,
      `${plan.bodyPhotosWeekly} body ${plan.bodyPhotosWeekly > 1 ? "photos" : "photo"} a week,`,
      `${team ? "with" : "without"} Team Chat.`,
    ].join(" ");
  }).join("\n");
  const body = `# Kaify Ai

> Kaify Ai is an AI fitness coaching app. One subscription gives you a team of four AI coaches: Alex (training), Maya (nutrition), Leo (body progress from photos) and Kai (a dragon companion for motivation). They share one memory, so what you tell one coach reaches the others. Plans cost ${prices} a month, or ${YEARLY_DISCOUNT_PERCENT}% less with yearly billing (US dollars, before tax).

## What Kaify Ai does

- **Alex, fitness coach:** writes workout plans for the equipment and time you have, swaps exercises, plans deload weeks and fits the plan to injuries and missed days.
- **Maya, nutritionist:** estimates calories and macros from a meal photo or a sentence and saves them only after you confirm. Knows your allergies and diet.
- **Leo, body analyst:** scores muscle groups from a photo and compares them with your last one. Tells Alex which group needs more work.
- **Kai, dragon companion:** daily motivation, streaks, gems and check-ins. Remembers dates that matter to you and asks how they went.
- **Team Chat (Pro and Premium):** once a week all four coaches meet with you in one chat, look at your week and end with one decision.
- **Exercise library:** 110 exercises, 32 of them for home, each with a moving demo and written steps.
- **Progress:** calories, protein, water, steps and weight by day, week and month.
- The coaches answer in 54 languages.

## Who it is for

People aged 16 and over who want training, food and motivation in one place, from complete beginners to experienced lifters.

## Plans

${plans}
- The three plans differ in how much you can write, how many photos you can send and in Team Chat. The coaches and the tools are the same in every plan.
- Trial: ${TRIAL_DAYS} days for ${formatPrice(TRIAL_PRICE_USD)}, for new members. It ends by itself and never renews.
- Payment through Creem (Merchant of Record). Cancel or switch at any time in Settings, Membership.
- All details: ${url("/pricing")}

## Where it runs

In the browser of a phone, tablet or computer. It can be added to the home screen. The iPhone and Android apps are not in the stores yet.

## Important

The coaches are AI, not people. Kaify Ai is not medical advice and does not replace a doctor, dietitian or physiotherapist. Calories and body scores from photos are estimates.

## Key pages

- [Home](${url("/")}): the coaches, the weekly team meeting, the exercise library and common questions
- [Pricing](${url("/pricing")}): plans side by side and payment questions
- [Help Center](${url("/help")}): answers about the account, the coaches, plans and payment, data and problems
- [Safety and your data](${url("/trust")}): what is stored, who processes it and how to delete it
- [About](${url("/about")})
- [Privacy Policy](${url("/privacy")})
- [Terms of Service](${url("/terms")})
- [Health disclaimer](${url("/disclaimer")})
- [Delete your account](${url("/delete-account")})

## Contact

${PRIVACY_EMAIL}
`;
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
    },
  });
}
