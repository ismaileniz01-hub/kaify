import { test, expect } from "@playwright/test";

/** The public site as a visitor uses it: prices, plans, help and the menu. */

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
