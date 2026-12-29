import { expect, test } from "@playwright/test";
import { previewGet } from "../lib/design-preview/fixtures";
import { dismissCookies, fakeSignedIn, sent } from "./fake-api";

test.use({
  extraHTTPHeaders: { "x-forwarded-for": "203.0.113.31" },
  timezoneId: "UTC",
  viewport: { width: 390, height: 844 },
});

test("a member who chose pounds trains in pounds, and kilograms are saved", async ({ page }) => {
  const api = await fakeSignedIn(page);
  for (const [path, data] of Object.entries(previewGet("en", null, null))) api.answers[`GET ${path}`] = () => data;
  // A phone that never saw the setting: the choice comes with the app-open bundle.
  const session = previewGet("en", null, null)["/api/session"] as { home: object };
  api.answers["GET /api/session"] = () => ({ ...session, home: { ...session.home, unitSystem: "imperial" } });
  await page.goto("/library");
  await dismissCookies(page);
  await page.getByRole("button", { name: "Start workout" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: /^(Start|Begin)/ }).first().click();
  await dialog.getByRole("button", { name: /set done|done/i }).first().click();
  await expect(dialog).toContainText("(lb)");
  await expect(dialog).not.toContainText(/\bkg\b/);
  // A long figure (132.5) must not push the button out of its box.
  const box = (await dialog.getByRole("group", { name: "Weight (lb)" }).boundingBox())!;
  const more = (await dialog.getByRole("group", { name: "Weight (lb)" }).getByRole("button").last().boundingBox())!;
  expect(more.x + more.width).toBeLessThanOrEqual(box.x + box.width - 8);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await dialog.getByRole("button", { name: /finish exercise/i }).click();
  const finish = dialog.getByRole("button", { name: /finish/i });
  await finish.click();
  if (await finish.count()) await finish.click();
  await expect.poll(() => sent(api, "POST /api/workout/session").at(-1)).toMatchObject({ status: "completed" });
  await expect(dialog).not.toContainText(/\d kg\b/);
  const { sets } = sent(api, "POST /api/workout/session").at(-1)! as { sets: { loadKg: number }[] };
  expect(sets[0].loadKg).toBeGreaterThan(0);
});

test("the closed form trial page shows the not-found screen", async ({ page }) => {
  await fakeSignedIn(page);
  await page.goto("/library/form-trial");
  await expect(page.locator("video")).toHaveCount(0);
  await expect(page.getByText(/404|not found|lost/i).first()).toBeVisible();
});
