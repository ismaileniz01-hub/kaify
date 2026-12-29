import { expect, test } from "@playwright/test";
import { fakeSignedIn } from "./fake-api";

test.describe("after paying", () => {
  test("it waits until the plan is really on, and never shows a price", async ({ page }) => {
    const api = await fakeSignedIn(page);
    api.profile.tier = null;
    api.profile.tierStartedAt = null;
    await page.goto("/pricing?checkout_return=creem"); // where payments started earlier come back
    await expect(page).toHaveURL(/\/checkout\/done$/);
    const title = page.getByRole("heading", { level: 1 });
    await expect(title).toHaveText("Checking your payment");
    await expect(page.getByRole("link", { name: "Open Kaify" })).toHaveCount(0);

    api.profile.tier = "pro"; // Creem's message has arrived
    api.profile.tierStartedAt = new Date().toISOString();
    await expect(title).toHaveText("You're in. Your coaches are ready.");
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

  test("a late payment says not to pay again, and can be checked again", async ({ page }) => {
    const api = await fakeSignedIn(page);
    api.profile.tier = null;
    api.profile.tierStartedAt = null;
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
    api.profile.tierStartedAt = new Date().toISOString();
    await page.getByRole("button", { name: "Check again" }).click();
    await expect(title).toHaveText("You're in. Your coaches are ready.");
  });
});

test("the plan picked on the price list is still there on the sign-up page", async ({ page }) => {
  await page.goto("/pricing");
  await page.getByRole("button", { name: /Pro/ }).and(page.locator("article button")).first().click();
  await expect(page).toHaveURL(/\/signup\?next=%2Fcheckout%3Fplan%3Dpro%26interval%3D(yearly|monthly)/);
  // "I already have an account" keeps it too.
  await expect(page.locator('a[href^="/login?mode=signin&next=%2Fcheckout%3Fplan%3Dpro"]')).toBeVisible();
});
