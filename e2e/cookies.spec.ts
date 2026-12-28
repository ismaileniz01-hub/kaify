import { test, expect, type Page } from "@playwright/test";

/** The cookie question as a brand-new visitor meets it. */

// Its own address: the page rate limit is per IP and the other specs share one.
test.use({ extraHTTPHeaders: { "x-forwarded-for": "203.0.113.14" }, locale: "en-GB" });

/** Every optional script the page asked for. */
async function optionalScripts(page: Page): Promise<string[]> {
  const asked: string[] = [];
  await page.route("https://cdn.sender.net/**", (route) => {
    asked.push(route.request().url());
    return route.fulfill({ contentType: "text/javascript", body: "" });
  });
  return asked;
}

/** The demo answers to a press, so the code that reads the stored choice has run too. */
async function settled(page: Page) {
  const line = page.getByRole("button", { name: "I had two slices of pizza" });
  await expect(async () => {
    await line.click();
    await expect(line).toHaveAttribute("aria-pressed", "true", { timeout: 500 });
  }).toPass();
  await page.waitForTimeout(500);
}

test("nothing optional loads before a yes, and a no is remembered", async ({ page }) => {
  const asked = await optionalScripts(page);
  await page.goto("/");
  const box = page.getByRole("dialog", { name: "We use cookies" });
  const no = box.getByRole("button", { name: "Reject optional" });
  const yes = box.getByRole("button", { name: "Accept" });
  await expect(no).toBeVisible();

  // Saying no must be as easy to see as saying yes.
  const look = (button: Element) => {
    const { backgroundColor, color, fontSize, fontWeight } = getComputedStyle(button);
    return { backgroundColor, color, fontSize, fontWeight, width: Math.round(button.getBoundingClientRect().width) };
  };
  expect(await no.evaluate(look)).toEqual(await yes.evaluate(look));

  await no.click();
  await expect(box).toBeHidden();
  await page.reload();
  await settled(page);
  await expect(box).toBeHidden();
  expect(asked).toEqual([]);
});

test("a yes switches the optional script on, and the footer takes it back", async ({ page }) => {
  const asked = await optionalScripts(page);
  await page.goto("/");
  await page.getByRole("dialog", { name: "We use cookies" }).getByRole("button", { name: "Accept" }).click();
  await expect.poll(() => asked.length).toBeGreaterThan(0);

  await page.getByRole("contentinfo").getByRole("button", { name: "Cookie preferences" }).click();
  const prefs = page.getByRole("dialog", { name: "Cookie preferences" });
  await prefs.getByRole("checkbox", { name: /Analytics and marketing/ }).uncheck();
  asked.length = 0;
  await Promise.all([page.waitForEvent("load"), prefs.getByRole("button", { name: "Save preferences" }).click()]);
  await settled(page);
  expect(asked).toEqual([]);
});
