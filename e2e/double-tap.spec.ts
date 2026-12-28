import { expect, test, type Page } from "@playwright/test";
import { dismissCookies, fakeSignedIn, sent, type FakeApi } from "./fake-api";

/**
 * A slow server and an impatient finger: whatever costs something, or is read
 * by someone, goes out once however often its button is tapped.
 */
test.use({ extraHTTPHeaders: { "x-forwarded-for": "203.0.113.11" }, timezoneId: "UTC" });

const slow = async (page: Page) => {
  await page.route(/\/api\//, async (route) => {
    if (route.request().method() !== "GET") await new Promise((resolve) => setTimeout(resolve, 700));
    await route.fallback();
  });
};

const settled = async (page: Page, api: FakeApi, key: string) => {
  await expect.poll(() => sent(api, key).length).toBeGreaterThan(0);
  await page.waitForTimeout(1_000);
  return sent(api, key).length;
};

test.describe("tapped twice, sent once", () => {
  test("a Freezie bought with gems", async ({ page }) => {
    const api = await fakeSignedIn(page);
    await slow(page);
    api.answers["POST /api/market/freezies"] = () => ({ gemBalance: 1000, freezieBalance: 3 });
    await page.goto("/trophy-road");
    await dismissCookies(page);
    await page.getByRole("tab", { name: "Effects" }).click();
    await page.locator(".mk-freeze button:enabled").first().dblclick();
    expect(await settled(page, api, "POST /api/market/freezies")).toBe(1);
  });

  test("the daily chest", async ({ page }) => {
    const api = await fakeSignedIn(page);
    await slow(page);
    api.answers["GET /api/market/chest"] = () => ({ canClaim: true, nextClaimAt: null, utcDate: "2026-12-28" });
    api.answers["POST /api/market/chest"] = () => ({
      alreadyClaimed: false,
      gemsAwarded: 5,
      freeziesAwarded: 0,
      gemBalance: 1245,
      freezieBalance: 2,
    });
    await page.goto("/trophy-road");
    await dismissCookies(page);
    await page.getByRole("button", { name: /open/i }).first().dblclick();
    expect(await settled(page, api, "POST /api/market/chest")).toBe(1);
  });

  test("a message to support", async ({ page }) => {
    const api = await fakeSignedIn(page);
    await slow(page);
    await page.goto("/settings/contact");
    await dismissCookies(page);
    await page.getByRole("textbox").fill("Paid twice");
    await page.getByRole("button", { name: "Send" }).dblclick();
    expect(await settled(page, api, "POST /api/support")).toBe(1);
  });

  test("a message to a coach", async ({ page }) => {
    const api = await fakeSignedIn(page);
    await slow(page);
    api.answers["GET /api/chat/kai"] = () => [];
    await page.goto("/chat/kai");
    await dismissCookies(page);
    await page.locator(".chat-composer").getByRole("textbox").fill("hello");
    await page.locator(".chat-composer button:enabled").last().dblclick();
    expect(await settled(page, api, "POST /api/chat/kai")).toBe(1);
  });
});
