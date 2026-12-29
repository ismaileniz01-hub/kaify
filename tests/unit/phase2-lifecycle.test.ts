import { describe, expect, it } from "vitest";
import {
  FORBIDDEN_PROPERTY_KEYS,
  PRODUCT_EVENT_NAMES,
  sanitizeProductEvent,
} from "@/lib/events/product-catalog";
import { isQuietHour } from "@/lib/notifications/quiet-hours";
import { resolveWeeklyReview } from "@/lib/activation/weekly-review";
import { resolveTodayJob } from "@/lib/activation/today-job";
import { COACH_STARTERS } from "@/lib/chat/starters";
import { matchPlan } from "@/lib/marketing/plan-match";
import {
  ELSEWHERE_COACH,
  PLAN_LIMITS,
  PRICING_PLANS,
  getDailyPrice,
  getElsewhereTotal,
  getMonthlySaving,
} from "@/lib/marketing/pricing-plans";
import { canUseTeamChat } from "@/lib/billing/team-chat-access";
import { signupBasicsSchema } from "@/lib/validations/signup-basics.schema";
import { readFileSync } from "node:fs";
import { join } from "node:path";

describe("F2 product events allowlist", () => {
  it("covers eleven families without PII keys", () => {
    expect(PRODUCT_EVENT_NAMES.length).toBeGreaterThan(40);
    expect(FORBIDDEN_PROPERTY_KEYS).toContain("email");
    expect(FORBIDDEN_PROPERTY_KEYS).toContain("referral_code");
  });

  it("rejects email and raw referral payloads", () => {
    expect(
      sanitizeProductEvent({
        name: "signup.otp_requested",
        properties: { email: "a@b.com" },
        idempotencyKey: "x".repeat(12),
      }),
    ).toMatchObject({ error: expect.stringContaining("email") });
    expect(
      sanitizeProductEvent({
        name: "referral.shared",
        properties: { referral_code: "ABC123" },
        idempotencyKey: "y".repeat(12),
      }),
    ).toMatchObject({ error: expect.stringContaining("referral_code") });
  });

  it("accepts hashed campaign ids", () => {
    const ok = sanitizeProductEvent({
      name: "referral.shared",
      properties: { channel: "os", campaign_id: "abcd1234abcd1234" },
      idempotencyKey: "z".repeat(12),
    });
    expect(ok).not.toHaveProperty("error");
  });
});

describe("F2 trust claims", () => {
  it("each step of the ladder is backed by the real limits", () => {
    const limits = readFileSync(
      join(process.cwd(), "supabase/migrations/20261220120000_chat_allowance_by_cost.sql"),
      "utf8",
    );
    const tokens = (tier: string) =>
      Number(limits.match(new RegExp(`monthly_text_tokens = (\\d+) where tier = '${tier}'`))?.[1]);
    expect(PRICING_PLANS.map((plan) => plan.usage)).toEqual([
      1,
      tokens("pro") / tokens("essential"),
      tokens("premium_max") / tokens("essential"),
    ]);
    expect(Object.values(PLAN_LIMITS).map((plan) => plan.tokens)).toEqual([
      tokens("essential"),
      tokens("pro"),
      tokens("premium_max"),
    ]);
    expect(Object.values(PLAN_LIMITS).map((plan) => plan.team)).toEqual([
      canUseTeamChat("essential"),
      canUseTeamChat("pro"),
      canUseTeamChat("premium_max"),
    ]);
    const [essential, pro, deluxe] = PRICING_PLANS;
    expect(essential.perks.join(" ")).not.toMatch(/team chat/i);
    expect(essential.missing.join(" ")).toMatch(/Team Chat/);
    expect(pro.perks.join(" ")).toMatch(/Team Chat/);
    expect(deluxe.perks.join(" ")).toMatch(/Team Chat/);
    expect(deluxe).toMatchObject({ name: "Deluxe", missing: [] });
  });

  it("has a text for every perk and every missing point", () => {
    const en = JSON.parse(readFileSync(join(process.cwd(), "lib/lang/en.json"), "utf8")) as Record<string, string>;
    for (const plan of PRICING_PLANS) {
      plan.perks.forEach((text, i) => expect(en[`pricing.plan.${plan.id}.perk.${i}`]).toBe(text));
      plan.missing.forEach((text, i) => expect(en[`pricing.plan.${plan.id}.missing.${i}`]).toBe(text));
    }
  });

  it("compares with the listed prices only, and says who the coaches are", () => {
    expect(PRICING_PLANS.map(getElsewhereTotal)).toEqual([195.96, 245.96, 345.96]);
    // More help costs more elsewhere too, so a higher plan keeps more in the pocket.
    expect(ELSEWHERE_COACH).toEqual({ essential: 149, pro: 199, premium: 299 });
    expect(PRICING_PLANS.map((plan) => getMonthlySaving(plan, "yearly"))).toEqual(["$183", "$225", "$317"]);
    expect(PRICING_PLANS.map((plan) => getMonthlySaving(plan, "monthly"))).toEqual(["$180", "$220", "$310"]);
    const perUse = (plan: (typeof PRICING_PLANS)[number]) => 1 - plan.priceMonthly / plan.usage / PRICING_PLANS[0].priceMonthly;
    expect(PRICING_PLANS.map((plan) => Math.floor(perUse(plan) * 100))).toEqual([0, 33, 41]);
    const en = JSON.parse(readFileSync(join(process.cwd(), "lib/lang/en.json"), "utf8")) as Record<string, string>;
    expect(en["pricing.save.explain"]).toMatch(/coaches in Kaify are AI/);
    expect(en["landing.value.comparison_note"]).toMatch(/coaches in Kaify are AI/);
  });

  it("the plan finder names the lowest plan that is enough", () => {
    const needs = { meals: 2, body: 1, usage: 1, team: false };
    expect(matchPlan(needs).id).toBe("essential");
    expect(matchPlan({ ...needs, team: true }).id).toBe("pro");
    expect(matchPlan({ ...needs, meals: 3 }).id).toBe("pro");
    expect(matchPlan({ ...needs, usage: 2.5 }).id).toBe("pro");
    expect(matchPlan({ ...needs, body: 3 }).id).toBe("premium");
    expect(matchPlan({ meals: 5, body: 3, usage: 4, team: true }).id).toBe("premium");
  });

  it("does not promise what no plan has", () => {
    for (const code of ["en", "tr"]) {
      const texts = JSON.parse(readFileSync(join(process.cwd(), `lib/lang/${code}.json`), "utf8")) as Record<string, string>;
      const site = Object.entries(texts).filter(([key]) => /^(landing|pricing|checkout)\./.test(key));
      const claims =
        /real coaches|human coach|fastest|priority|\bVIP\b|deepest|most (?:popular|chosen)|checks? your form|unlimited|guarantee|risk.free|en hızlı|öncelikli|en çok seçilen|en popüler|formunu kontrol|sınırsız|garanti/i;
      expect(site.filter(([, text]) => claims.test(text)), code).toEqual([]);
    }
  });

  it("shows the charged amount beside every daily price", () => {
    expect(PRICING_PLANS.map((plan) => [getDailyPrice(plan, "monthly"), getDailyPrice(plan, "yearly")])).toEqual([
      [0.49, 0.39],
      [0.82, 0.66],
      [1.15, 0.92],
    ]);
    for (const file of ["PricingPage", "LandingHero", "LandingAbout", "LandingStickyBar", "LandingPricingCTA"]) {
      const source = readFileSync(join(process.cwd(), `components/landing/${file}.tsx`), "utf8");
      expect(source, file).toContain("getDailyPrice(");
      expect(source, file).toMatch(/getChargedAmount\(|getYearlyTotal\(/);
    }
  });

  it("does not claim human coaches in English source copy", () => {
    const en = JSON.parse(readFileSync(join(process.cwd(), "lib/lang/en.json"), "utf8")) as Record<string, string>;
    expect(en["landing.coaches.intro"].toLowerCase()).toContain("ai");
    expect(en["landing.coaches.intro"].toLowerCase()).not.toContain("real coaches");
    expect(en["landing.leaderboard.live_note"].toLowerCase()).not.toContain("live rankings update daily");
  });
});

describe("F2 progressive signup", () => {
  it("requires only name, birth date, and country before checkout", () => {
    expect(
      signupBasicsSchema.safeParse({
        displayName: "Ada",
        birthDate: "1999-01-01",
        countryCode: "tr",
        locale: "en",
      }).success,
    ).toBe(true);
  });

  it("asks coaching questions before account, with payment after the wizard", () => {
    const src = readFileSync(
      join(process.cwd(), "components/auth/SignupWizard.tsx"),
      "utf8",
    );
    const full = src.match(/const FULL_FLOW[\s\S]*?;/)?.[0] ?? "";
    expect(full).toContain('"email"');
    expect(full).toContain('"about"');
    expect(full).toContain('"nutrition"');
    expect(full).toContain('"verify"');
    expect(full).not.toContain('"account"');
    expect(src).toContain("progressTotal");
    expect(src).toContain("redirectToWebCheckoutAfterSignup");
  });
});

describe("F2 weekly review and recovery", () => {
  it("picks one next action", () => {
    expect(resolveWeeklyReview({ workouts: 0, meals: 4, waterDays: 4, streak: 5 }).nextAction).toBe(
      "log_workout",
    );
    expect(resolveWeeklyReview({ workouts: 5, meals: 7, waterDays: 7, streak: 10 }).nextAction).toBe(
      "continue",
    );
  });

  it("uses a guilt-free recovery task after inactivity", () => {
    const job = resolveTodayJob({
      checkedInToday: false,
      goalsConfigured: true,
      inactivityDays: 14,
    });
    expect(job.recovery).toBe(true);
    expect(job.kind).toBe("check_in");
  });
});

describe("F2 notification quiet hours", () => {
  it("suppresses overnight windows", () => {
    expect(isQuietHour(23, 22, 7)).toBe(true);
    expect(isQuietHour(8, 22, 7)).toBe(false);
    expect(isQuietHour(12, null, null)).toBe(false);
  });
});

describe("F2 coach starters", () => {
  it("ships role-specific starters including Leo safety copy key", () => {
    expect(COACH_STARTERS.alex.length).toBeGreaterThan(0);
    expect(COACH_STARTERS.leo.some((row) => row.id.includes("scan"))).toBe(true);
  });
});

describe("F2 event family producers", () => {
  it("emits at least one event in each of the eleven families", () => {
    const roots = [
      readFileSync(join(process.cwd(), "lib/events/product.ts"), "utf8"),
      readFileSync(join(process.cwd(), "lib/services/home.service.ts"), "utf8"),
      readFileSync(join(process.cwd(), "lib/services/creem-billing.service.ts"), "utf8"),
      readFileSync(join(process.cwd(), "lib/services/notifications.service.ts"), "utf8"),
      readFileSync(join(process.cwd(), "lib/services/analytics-confirmation.service.ts"), "utf8"),
      readFileSync(join(process.cwd(), "lib/services/referral.service.ts"), "utf8"),
      readFileSync(join(process.cwd(), "app/api/events/route.ts"), "utf8"),
      readFileSync(join(process.cwd(), "native-app/src/App.tsx"), "utf8"),
    ].join("\n");
    for (const family of [
      "acquisition.",
      "native.",
      "signup.",
      "onboarding.",
      "activation.",
      "session.",
      "notification.",
      "billing.",
      "reactivation.",
      "referral.",
      "scan.",
    ]) {
      expect(roots, family).toContain(family);
    }
  });
});
