import { expect, test, type Page } from "@playwright/test";

/**
 * Membership page and the chat allowance notes, with every API answer faked in
 * the browser: no account, no payment provider.
 */
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

/** percent: the month; week and day: the shares of it, in percent. */
type Fake = { percent?: number; week?: number; day?: number; ending?: boolean; failed?: boolean };

async function fakeMember(page: Page, state: Fake = {}) {
  let { ending = false } = state;
  let verified = false;
  let week = state.week ?? 30;
  const changes: string[] = [];
  const renews = inDays(24);
  const tier = state.failed ? null : "essential";
  const profile = {
    id: "00000000-0000-4000-8000-000000000001",
    displayName: "Deniz",
    gender: "male",
    equipmentAccess: "gym",
    isNatural: true,
    countryCode: "US",
    locale: "en",
    timezone: "UTC",
    role: "user",
    onboardingStatus: "completed",
    tier,
    tierStartedAt: inDays(-50),
    billingCycle: "monthly",
    paymentIssue: state.failed,
    createdAt: inDays(-90),
    updatedAt: inDays(-1),
  };
  const node = (percent: number, days: number, limit = 1_000_000) => ({
    used: (percent * limit) / 100,
    limit,
    remaining: Math.max(limit - (percent * limit) / 100, 0),
    percent,
    warning: null,
    resetsAt: inDays(days),
  });
  const plan = () => ({
    status: state.failed ? "expired" : "active",
    planLabel: "Essential",
    planId: tier,
    interval: "monthly",
    paid: !state.failed,
    lifetime: false,
    paymentIssue: Boolean(state.failed),
    renewsAt: ending || state.failed ? null : renews,
    endsAt: ending ? renews : null,
    scheduledChange: ending ? "cancel" : null,
    scheduledChangeAt: ending ? renews : null,
    manageable: !state.failed,
  });

  await page.context().addCookies([
    { name: "sb-ci-stub-auth-token", value: "x", domain: "127.0.0.1", path: "/" },
    { name: "sb-ci-stub-auth-token", value: "x", domain: "localhost", path: "/" },
  ]);
  await page.addInitScript(() => {
    localStorage.setItem("kaify-lang", "en");
    localStorage.setItem("kaify.intro.v1", "1");
  });
  await page.route(/\/api\//, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace("/api/v1/", "/api/");
    const key = `${request.method()} ${path}`;
    const ok = (data: unknown) => route.fulfill({ json: { success: true, data } });
    const fail = (status: number, code: string) =>
      route.fulfill({ status, json: { success: false, error: { code, message: code } } });
    switch (key) {
      case "GET /api/session":
        return ok({
          profile,
          gems: { balance: 0, lifetimeEarned: 0, lifetimeSpent: 0 },
          streak: { currentStreak: 1, longestStreak: 1, freezieBalance: 0 },
          referral: { referralCode: "KAI" },
          isAdmin: false,
        });
      case "GET /api/profile":
      case "PATCH /api/profile":
        return ok(profile);
      case "GET /api/usage": {
        const text = node(state.percent ?? 42, 9);
        return ok({
          tier,
          textTokens: text,
          textWeek: node(week, 4, 250_000),
          textDay: node(state.day ?? 20, 0.5, 35_714),
          mayaPhoto: node(0, 1),
          leoPhoto: node(0, 5),
        });
      }
      case "GET /api/billing/status":
        return ok(plan());
      case "GET /api/billing/payments":
        return ok([{ id: "t1", date: inDays(-6), amount: 14.99, currency: "USD", status: "paid" }]);
      case "POST /api/billing/subscription":
        changes.push(request.postDataJSON().action);
        ending = request.postDataJSON().action === "cancel";
        return ok(plan());
      case "PATCH /api/billing/subscription":
        if (!verified) return fail(403, "STEP_UP_REQUIRED");
        changes.push(request.postDataJSON().planId);
        return ok({ accepted: true });
      case "POST /api/auth/step-up/verify":
        verified = true;
        return ok({});
      case "GET /api/chat/kai":
      case "GET /api/chat/maya":
        return ok([]);
      case "POST /api/chat/kai":
        week = 100;
        return route.fulfill({
          status: 403,
          json: {
            success: false,
            error: { code: "QUOTA_EXCEEDED", message: "x", details: { resource: "text_tokens", period: "week" } },
          },
        });
      default:
        return request.method() === "GET" ? fail(404, "NOT_FOUND") : ok({});
    }
  });
  return changes;
}

async function dismissCookies(page: Page) {
  await page
    .getByRole("dialog", { name: /cookie/i })
    .getByRole("button", { name: /reject/i })
    .click();
}

// Its own address: the page rate limit is per IP and the other specs share one.
test.use({ extraHTTPHeaders: { "x-forwarded-for": "203.0.113.7" } });

test.describe("membership", () => {
  test("cancel keeps access until the period end and can be taken back", async ({ page }) => {
    const changes = await fakeMember(page);
    await page.goto("/membership");
    await dismissCookies(page);
    await expect(page.getByText(/^Renews on /)).toBeVisible();
    await expect(page.getByText("42% used")).toBeVisible();

    await page.getByRole("button", { name: "Cancel plan" }).click();
    const dialog = page.locator("[data-motion-dialog]");
    await expect(dialog).toContainText("Everything stays open until");
    expect(changes).toEqual([]);
    await dialog.getByRole("button", { name: "Cancel plan" }).click();
    await expect(page.getByText(/^Your plan ends on /)).toBeVisible();

    await expect(dialog).toHaveCount(0);
    await page.getByRole("button", { name: "Keep my plan" }).click();
    await expect(page.getByText(/^Renews on /)).toBeVisible();
    expect(changes).toEqual(["cancel", "resume"]);
  });

  test("a plan change is confirmed, then asks for the emailed code", async ({ page }) => {
    const changes = await fakeMember(page);
    await page.goto("/membership");
    await dismissCookies(page);
    await page.getByRole("button", { name: "Switch to Pro" }).click();
    const dialog = page.locator("[data-motion-dialog]");
    await expect(dialog).toContainText("You pay only the difference");
    await expect(dialog).toContainText("$24.99");
    await dialog.getByRole("button", { name: "Switch to Pro" }).click();
    const code = page.locator('input[autocomplete="one-time-code"]');
    await page.getByRole("button", { name: /send/i }).click();
    await code.fill("123456");
    expect(changes).toEqual([]);
    await page.getByRole("button", { name: /verify|confirm/i }).click();
    await expect(page.getByText("Your plan change is on its way")).toBeVisible();
    expect(changes).toEqual(["pro"]);
  });

  test("a failed payment leads here from the app, to update the card", async ({ page }) => {
    await fakeMember(page, { failed: true });
    await page.goto("/streak");
    await expect(page).toHaveURL(/\/membership$/);
    await expect(page.getByText("Your last payment didn't go through")).toBeVisible();
    await expect(page.getByRole("button", { name: "Update card" })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Switch to/ })).toHaveCount(0);
  });
});

test.describe("chat allowance", () => {
  test("near the limit: a note that can be closed, and chat stays open", async ({ page }) => {
    await fakeMember(page, { percent: 84 });
    await page.goto("/chat/kai");
    await dismissCookies(page);
    const note = page.locator(".chat-limit--near");
    await expect(note).toContainText("You've used 84% of this month's chat.");
    await expect(page.locator(".chat-composer")).toBeVisible();
    await note.getByRole("button").click();
    await expect(note).toHaveCount(0);
    await page.reload();
    await expect(page.locator(".chat-composer")).toBeVisible();
    await expect(note).toHaveCount(0);
  });

  test("used up: a kind note with the renewal date replaces the composer", async ({ page }) => {
    await fakeMember(page, { percent: 100 });
    await page.goto("/chat/kai");
    const note = page.locator(".chat-limit--full");
    await expect(note).toContainText("You've used all of this month's chat");
    await expect(note.getByRole("link", { name: "View plans" })).toHaveAttribute("href", "/membership#plans");
    await expect(page.locator(".chat-composer")).toHaveCount(0);
  });

  test("past today's average: a small note once, and chat stays open", async ({ page }) => {
    await fakeMember(page, { week: 45, day: 130 });
    await page.goto("/chat/kai");
    await dismissCookies(page);
    const note = page.locator(".chat-limit--near");
    await expect(note).toContainText("You're past today's average.");
    await expect(page.locator(".chat-composer")).toBeVisible();
    await note.getByRole("button").click();
    await page.reload();
    await expect(page.locator(".chat-composer")).toBeVisible();
    await expect(note).toHaveCount(0);
  });

  test("Maya still takes photos when only the monthly chat is used up", async ({ page }) => {
    await fakeMember(page, { percent: 100 });
    await page.goto("/chat/maya");
    await expect(page.locator(".chat-limit--full")).toBeVisible();
    await expect(page.locator(".chat-composer")).toBeVisible();
  });

  test("a message refused for the week says when to come back, not 'no permission'", async ({ page }) => {
    await fakeMember(page);
    await page.goto("/chat/kai");
    await dismissCookies(page);
    await page.locator(".chat-composer").getByRole("textbox").fill("hello");
    await page.keyboard.press("Enter");
    await expect(page.locator(".chat-limit--full")).toContainText("You've used all of this week's chat");
    await expect(page.locator(".chat-composer")).toHaveCount(0);
  });
});
