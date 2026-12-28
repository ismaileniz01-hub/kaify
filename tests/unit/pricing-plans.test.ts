/**
 * The numbers people pay for: what the pricing page says is what the database
 * allows and what the checkout charges.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TRIAL_DAYS, TRIAL_PRICE_USD } from "@/lib/billing/trial";
import { canUseTeamChat } from "@/lib/billing/team-chat-access";
import site from "@/lib/lang/site/en.json";
import { LAUNCH_OFFER } from "@/lib/marketing/launch-offer";
import { NUTRITIONIST_VISIT, TRAINER_SESSION } from "@/lib/marketing/market-prices";
import {
  PRICING_PLANS,
  YEARLY_DISCOUNT_PERCENT,
  getYearlyMonthlyEquivalent,
  getYearlyTotal,
  messagesPerMonth,
} from "@/lib/marketing/pricing-plans";

const COLUMNS = ["monthly_text_tokens", "maya_photos_daily", "leo_photos_weekly"] as const;
type Limits = Record<(typeof COLUMNS)[number], number>;

/** tier_limits after all migrations, in the order they run. */
function limitsInDatabase(): Record<string, Limits> {
  const dir = join(process.cwd(), "supabase/migrations");
  const tiers: Record<string, Limits> = {};
  for (const file of readdirSync(dir).filter((name) => name.endsWith(".sql")).sort()) {
    const sql = readFileSync(join(dir, file), "utf8").replace(/--[^\n]*/g, "");
    const change =
      /insert into public\.tier_limits \([^)]*\)\s*values\s*([\s\S]*?)on conflict|update public\.tier_limits\s+set\s+([\s\S]*?)\s+where tier = '(\w+)'/g;
    for (const [, rows, assignments, tier] of sql.matchAll(change)) {
      if (rows) {
        for (const [, name, ...values] of rows.matchAll(/\('(\w+)',\s*(\d+),\s*(\d+),\s*(\d+)\)/g)) {
          tiers[name!] = Object.fromEntries(COLUMNS.map((column, i) => [column, Number(values[i])])) as Limits;
        }
      } else {
        for (const [, column, value] of assignments!.matchAll(/(\w+)\s*=\s*(\d+)/g)) {
          tiers[tier!]![column as keyof Limits] = Number(value);
        }
      }
    }
  }
  return tiers;
}

describe("plans on the pricing page", () => {
  it("allow exactly what the database allows", () => {
    const db = limitsInDatabase();
    for (const plan of PRICING_PLANS) {
      expect(db[plan.id === "premium" ? "premium_max" : plan.id], plan.id).toEqual({
        monthly_text_tokens: plan.tokensMonthly,
        maya_photos_daily: plan.mealPhotosDaily,
        leo_photos_weekly: plan.bodyPhotosWeekly,
      });
    }
  });

  it("cost a fifth less with yearly billing, and the month shown is the year divided by twelve", () => {
    expect(YEARLY_DISCOUNT_PERCENT).toBe(20);
    expect(PRICING_PLANS.map(getYearlyTotal)).toEqual([143.9, 239.9, 335.9]);
    expect(PRICING_PLANS.map(getYearlyMonthlyEquivalent)).toEqual([11.99, 19.99, 27.99]);
  });

  it("keep Team Chat for Pro and Premium", () => {
    expect(["trial", "essential", "pro", "premium_max", null].filter(canUseTeamChat)).toEqual(["pro", "premium_max"]);
    expect(site["site.price.table.team"]).toBeTruthy();
  });

  it("name one plan as our recommendation, with round message counts", () => {
    expect(PRICING_PLANS.filter((plan) => plan.recommended).map((plan) => plan.id)).toEqual(["pro"]);
    expect(PRICING_PLANS.map(messagesPerMonth)).toEqual([500, 1250, 2000]);
    expect([TRIAL_DAYS, TRIAL_PRICE_USD]).toEqual([3, 1.99]);
  });
});

describe("prices next to ours", () => {
  it("cross out only a price that is charged today", () => {
    const price = readFileSync(join(process.cwd(), "components/site/pricing/PlanPrice.tsx"), "utf8");
    expect(price).toContain("const monthly = formatPrice(plan.priceMonthly);");
    expect(price.match(/<s\b[^>]*>[^<]*<\/s>/g)).toEqual(["<s aria-hidden>{monthly}</s>"]);
  });

  it("announce a later price only with a date that is still ahead", () => {
    if (LAUNCH_OFFER === null) return;
    expect(Date.parse(LAUNCH_OFFER.until)).toBeGreaterThan(Date.now());
    for (const plan of PRICING_PLANS) expect(LAUNCH_OFFER.after[plan.id]).toBeGreaterThan(plan.priceMonthly);
  });

  it("name a public source for what others charge", () => {
    for (const price of [TRAINER_SESSION, NUTRITIONIST_VISIT]) {
      expect(price.source).toMatch(/^https:\/\//);
      expect(price.low).toBeLessThan(price.high);
    }
  });
});
