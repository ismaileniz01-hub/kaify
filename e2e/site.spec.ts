import { test, expect } from "@playwright/test";
import { fakeSignedIn, sent } from "./fake-api";

/** The public site as a visitor uses it: prices, plans, paying, help and the menu. */

// Its own address: the page rate limit is per IP and the other specs share one.
test.use({ extraHTTPHeaders: { "x-forwarded-for": "203.0.113.12" } });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("kaify-lang", "en");
    localStorage.setItem(
      "kaify_cookie_consent",
      JSON.stringify({ choice: "rejected", version: "2026-08-21", at: new Date().toISOString() }),
    );
  });
});

test.describe("pricing", () => {
  test("opens with yearly billing and crosses out only the real monthly price", async ({ page }) => {
    await page.goto("/pricing");
    const pro = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Pro", exact: true }) });
    await expect(pro).toContainText("$19.99");
    await expect(pro.locator("s")).toHaveText("$24.99");
    await expect(pro).toContainText("$239.90 once a year");

    await page.getByRole("button", { name: "Monthly", exact: true }).click();
    await expect(pro).toContainText("$24.99");
    await expect(pro.locator("s")).toHaveCount(0);
  });

  test("Team Chat is off in Essential and on in Pro and Premium", async ({ page }) => {
    await page.goto("/pricing");
    for (const [plan, text] of [
      ["Essential", "No Team Chat"],
      ["Pro", "Weekly Team Chat with all four coaches"],
      ["Premium", "Weekly Team Chat with all four coaches"],
    ] as const) {
      const card = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: plan, exact: true }) });
      await expect(card, plan).toContainText(text);
    }
  });

  test("a new visitor's plan and billing travel through sign-up to the checkout", async ({ page }) => {
    await page.goto("/pricing");
    await page.getByRole("button", { name: "Monthly", exact: true }).click();
    await page.getByRole("button", { name: "Get Essential" }).first().click();
    await expect(page).toHaveURL(/\/signup\?next=/);
    expect(new URL(page.url()).searchParams.get("next")).toBe("/checkout?plan=essential&interval=monthly");
  });
});

test.describe("checkout", () => {
  test("asks for the tick first, then sends exactly the chosen plan to the payment page", async ({ page }) => {
    const api = await fakeSignedIn(page);
    api.profile.tier = null;
    api.answers["POST /api/billing/checkout"] = () => ({ url: "https://checkout.creem.io/ch_test" });
    await page.route("https://checkout.creem.io/**", (route) =>
      route.fulfill({ contentType: "text/html", body: "<h1>Creem</h1>" }),
    );
    await page.goto("/checkout?plan=premium&interval=yearly");
    await expect(page.locator(".s-order__amount")).toHaveText("$335.90");
    await expect(page.getByText("Renews every year for $335.90")).toBeVisible();

    const pay = page.getByRole("button", { name: "Continue to secure payment" });
    await pay.click();
    await expect(page.getByText("Please tick the box above to continue.")).toBeVisible();
    expect(sent(api, "POST /api/billing/checkout")).toEqual([]);

    await page.getByRole("checkbox").check();
    await pay.click();
    await expect(page.getByRole("heading", { name: "Creem" })).toBeVisible();
    expect(sent(api, "POST /api/billing/checkout")).toEqual([
      { planId: "premium", interval: "yearly", withdrawalConsent: true },
    ]);
    expect(sent(api, "POST /api/consent")[0]).toMatchObject({ consentType: "terms_privacy" });
  });

  test("the trial is one small order, and a second one is refused in plain words", async ({ page }) => {
    const api = await fakeSignedIn(page);
    api.profile.tier = null;
    api.answers["POST /api/billing/checkout"] = () => new Error("CONFLICT");
    await page.goto("/checkout/trial");
    await expect(page.locator(".s-order__amount")).toHaveText("$1.99");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Continue to payment" }).click();
    await expect(page.getByText("The trial is for new members. Pick a plan to continue.")).toBeVisible();
    expect(sent(api, "POST /api/billing/checkout")).toEqual([{ planId: "trial", withdrawalConsent: true }]);
  });

  test("back from paying: it waits until the plan is really on, and never shows a price", async ({ page }) => {
    const api = await fakeSignedIn(page);
    api.profile.tier = null;
    await page.goto("/pricing?checkout_return=creem"); // where payments started earlier come back
    await expect(page).toHaveURL(/\/checkout\/done$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Checking your payment");
    await expect(page.getByRole("link", { name: "Open Kaify" })).toHaveCount(0);

    api.profile.tier = "pro"; // Creem's message has arrived
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("You're in. Your coaches are ready.");
    await expect(page.getByRole("link", { name: "Open Kaify" })).toHaveAttribute("href", "/welcome");
    await expect(page.getByText("$")).toHaveCount(0);
  });

  test("a trial member who bought a full plan waits for the full plan", async ({ page }) => {
    const api = await fakeSignedIn(page);
    api.profile.tier = "trial";
    // Creem puts its own order numbers behind the address.
    await page.goto("/checkout/done?plan=premium_max&checkout_id=ch_1&order_id=ord_1");
    const title = page.getByRole("heading", { level: 1 });
    await expect(title).toHaveText("Checking your payment");
    await page.waitForTimeout(1_700); // it has looked at least twice
    await expect(title).toHaveText("Checking your payment");
    api.profile.tier = "premium_max";
    await expect(title).toHaveText("You're in. Your coaches are ready.");
  });

  test("a payment that takes long says not to pay again, and can be checked again", async ({ page }) => {
    const api = await fakeSignedIn(page);
    api.profile.tier = null;
    await page.clock.install();
    await page.goto("/checkout/done");
    const title = page.getByRole("heading", { level: 1 });
    await expect(title).toHaveText("Checking your payment");
    await expect(async () => {
      await page.clock.runFor(15_000);
      await expect(title).toHaveText("Your plan isn't on yet", { timeout: 200 });
    }).toPass();
    await expect(page.getByText("please don't pay again")).toBeVisible();

    api.profile.tier = "pro";
    await page.getByRole("button", { name: "Check again" }).click();
    await expect(title).toHaveText("You're in. Your coaches are ready.");
  });

  test("members with a plan are sent to their membership, never into a second subscription", async ({ page }) => {
    await fakeSignedIn(page);
    await page.goto("/checkout?plan=premium&interval=yearly");
    await expect(page.getByRole("checkbox")).toHaveCount(0);
    await page.getByRole("button", { name: /already have a plan/ }).click();
    await expect(page).toHaveURL(/\/membership/);
  });
});

test.describe("help center", () => {
  test("search finds an answer without exact spelling, and says when there is none", async ({ page }) => {
    await page.goto("/help");
    const search = page.getByRole("searchbox");
    await search.fill("CANCÉL");
    await expect(page.getByRole("status").filter({ hasText: /\d/ })).toBeVisible();
    await expect(page.locator("details summary", { hasText: /cancel/i }).first()).toBeVisible();
    await search.fill("zzzz");
    await expect(page.getByRole("status").filter({ hasText: "zzzz" })).toBeVisible();
    await expect(page.locator("details")).toHaveCount(0);
  });

  test("a link to one answer opens it", async ({ page }) => {
    await page.goto("/help#plans-2");
    await expect(page.locator("details#plans-2")).toHaveAttribute("open", "");
    await expect(page.locator("details#plans-2")).toBeInViewport();
  });
});

test("the phone menu opens, closes with Escape and gives the focus back", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const toggle = page.locator("header button[aria-expanded]");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("link", { name: "Help", exact: true }).first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toBeFocused();
});

test("an address that does not exist is a real 404, in the visitor's language, with a way on", async ({ page }) => {
  const blocked: string[] = [];
  page.on("console", (message) => {
    if (message.text().includes("Content Security Policy")) blocked.push(message.text());
  });
  await page.addInitScript(() => localStorage.setItem("kaify-lang", "tr"));
  const answer = await page.goto("/no-such-page/at-all");
  expect(answer?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sayfa bulunamadı");
  await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
  await page.getByRole("main").getByRole("link", { name: "Yardım merkezi" }).click();
  await expect(page).toHaveURL(/\/help$/);
  expect(blocked).toEqual([]);
});
