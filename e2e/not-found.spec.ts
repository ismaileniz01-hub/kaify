import { expect, test } from "@playwright/test";
import { fakeSignedIn } from "./fake-api";

test.describe("an address that does not exist", () => {
  test.use({ locale: "tr-TR" });

  test("speaks the visitor's language and leads home", async ({ page }) => {
    const response = await page.goto("/no-such-page/at-all");
    expect(response?.status()).toBe(404);
    await expect(page.locator("html")).toHaveAttribute("lang", "tr");
    await expect(page.getByRole("heading", { name: "Sayfa bulunamadı" })).toBeVisible();
    await expect(page.locator('a[href="/"]')).toBeVisible();
  });

  test("leads a member back into the app", async ({ page }) => {
    await fakeSignedIn(page, { lang: "tr" });
    await page.goto("/no-such-page");
    await expect(page.locator('a[href="/welcome"]')).toBeVisible();
  });
});
