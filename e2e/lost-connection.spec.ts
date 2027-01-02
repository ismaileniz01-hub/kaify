import { expect, test, type Page } from "@playwright/test";
import { previewGet } from "../lib/design-preview/fixtures";
import { dismissCookies, fakeSignedIn, sent, type FakeApi } from "./fake-api";

/** A phone in a gym cellar: answers fail, the line drops, and nothing is lost. */
test.use({
  extraHTTPHeaders: { "x-forwarded-for": "203.0.113.12" },
  timezoneId: "UTC",
  viewport: { width: 390, height: 844 },
});

const member = async (page: Page): Promise<FakeApi> => {
  const api = await fakeSignedIn(page);
  for (const [path, data] of Object.entries(previewGet("en", null, null))) api.answers[`GET ${path}`] = () => data;
  api.answers["POST /api/check-in"] = () => new Error("CONFLICT");
  return api;
};

test("messages: the coaches stay when the list cannot load", async ({ page }) => {
  const api = await member(page);
  api.failing.add("GET /api/messages");
  await page.goto("/messages");
  await dismissCookies(page);
  await expect(page.locator(".ms-card")).toHaveCount(4);
  await page.getByRole("button", { name: "Dismiss" }).click();
  await expect(page.locator(".ms-card--ghost")).toHaveCount(0);
  await expect(page.locator(".ms-card")).toHaveCount(4);
});

test("chat: the history can be asked for again", async ({ page }) => {
  const api = await member(page);
  api.failing.add("GET /api/chat/kai");
  await page.goto("/chat/kai");
  await dismissCookies(page);
  const again = page.getByRole("button", { name: "Retry" });
  await expect(again).toBeVisible();
  api.failing.clear();
  await again.click();
  await expect(page.getByText("How did it go?")).toBeVisible();
  await expect(again).toHaveCount(0);
});

test("team chat and home week: a failed load offers a retry", async ({ page }) => {
  const api = await member(page);
  api.failing.add("GET /api/chat/team").add("GET /api/analytics");
  await page.goto("/chat/team");
  await dismissCookies(page);
  await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
  await page.goto("/welcome");
  const week = page.locator(".hb-week");
  await expect(week.getByRole("alert")).toBeVisible();
  api.failing.clear();
  await week.getByRole("button", { name: "Retry" }).click();
  await expect(week.locator(".hb-chart")).toBeVisible();
});

test("a screen that failed offline fills by itself when the line is back", async ({ page, context }) => {
  const api = await member(page);
  api.failing.add("GET /api/messages");
  await page.goto("/messages");
  await dismissCookies(page);
  await expect(page.getByRole("alert").first()).toBeVisible();
  await context.setOffline(true);
  await expect(page.locator(".offline-banner")).toBeVisible();
  api.failing.clear();
  await context.setOffline(false);
  await expect(page.locator(".offline-banner")).toHaveCount(0);
  await expect(page.getByRole("alert").filter({ hasText: /./ })).toHaveCount(0);
});

test("a message written offline goes out once when the line is back", async ({ page, context }) => {
  const api = await member(page);
  await page.goto("/chat/kai");
  await dismissCookies(page);
  await expect(page.getByText("How did it go?")).toBeVisible();
  await context.setOffline(true);
  await page.locator(".chat-composer").getByRole("textbox").fill("Written in the cellar");
  await page.locator(".chat-composer button:enabled").last().click();
  await page.waitForTimeout(500);
  expect(sent(api, "POST /api/chat/kai")).toHaveLength(0);
  await context.setOffline(false);
  await expect.poll(() => sent(api, "POST /api/chat/kai").length).toBe(1);
  await page.waitForTimeout(1_000);
  expect(sent(api, "POST /api/chat/kai")).toHaveLength(1);
});

test("a workout survives a failed save and a closed app", async ({ page }) => {
  const api = await member(page);
  api.failing.add("POST /api/workout/session");
  await page.goto("/library");
  await dismissCookies(page);
  const start = page.getByRole("button", { name: "Start workout" });
  await start.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: /^(Start|Begin)/ }).first().click();
  await dialog.getByRole("button", { name: /set done|done/i }).first().click();
  await dialog.getByRole("button", { name: /finish exercise/i }).click();

  await page.reload();
  await start.or(page.getByRole("button", { name: /workout/i })).first().click();
  const finish = dialog.getByRole("button", { name: /finish/i });
  await expect(dialog.locator('.wr-dots [data-done="true"]')).toHaveCount(1);
  await finish.click();
  await finish.click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  api.failing.clear();
  await dialog.getByRole("button", { name: /again|retry/i }).click();
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  const last = sent(api, "POST /api/workout/session").at(-1)!;
  expect(last).toMatchObject({ status: "completed" });
  expect(last.sets).toHaveLength(1);
});
